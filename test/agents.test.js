"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { AGENT_STEPS, validateAgentInput } = require("../agents/definitions");
const { runAgentPipeline } = require("../agents/runner");

const input = {
  company: "Empresa",
  program: "Programa",
  assets: "example.com dentro del scope indicado",
  policy: "Política oficial con alcance, límites y exclusiones",
  material: "Observación manual redactada"
};

test("define exactamente cuatro agentes en el orden de trabajo", () => {
  assert.deepEqual(AGENT_STEPS.map(agent => agent.id), ["analyst", "researcher", "writer", "submitter"]);
});

test("el investigador no tiene permiso para escanear ni explotar objetivos", () => {
  const researcher = AGENT_STEPS.find(agent => agent.id === "researcher").instruction.toLowerCase();
  assert.match(researcher, /no escanees/);
  assert.match(researcher, /no pruebes exploits/);
  assert.match(researcher, /únicamente el material/);
});

test("el enviador solo prepara un borrador y no envía", () => {
  const submitter = AGENT_STEPS.find(agent => agent.id === "submitter").instruction.toLowerCase();
  assert.match(submitter, /no envíes nada/);
  assert.match(submitter, /revisión humana/);
});

test("rechaza trabajos sin empresa, programa, alcance o política", () => {
  assert.equal(validateAgentInput({}).ok, false);
  assert.equal(validateAgentInput({ company: "Empresa", program: "Programa", assets: "example.com", policy: "Reglas oficiales de prueba" }).ok, false);
});

test("acepta y limita los datos de entrada", () => {
  const result = validateAgentInput({ ...input, company: " Empresa " });
  assert.equal(result.ok, true);
  assert.equal(result.value.company, "Empresa");
});

test("ejecuta los cuatro agentes secuencialmente y pasa el contexto anterior", async () => {
  const calls = [];
  const outputs = await runAgentPipeline(input, async (instruction, context) => {
    calls.push({ instruction, context });
    return "resultado-" + calls.length;
  });
  assert.deepEqual(outputs.map(item => item.id), ["analyst", "researcher", "writer", "submitter"]);
  assert.equal(calls.length, 4);
  assert.match(calls[1].context, /RESULTADO BOT ANALISTA:\nresultado-1/);
  assert.match(calls[2].context, /RESULTADO BOT INVESTIGADOR:\nresultado-2/);
});

test("si falla un agente no se ejecutan los siguientes", async () => {
  let calls = 0;
  await assert.rejects(runAgentPipeline(input, async () => {
    calls += 1;
    throw new Error("fallo simulado");
  }), /fallo simulado/);
  assert.equal(calls, 1);
});

test("si se cancela entre agentes no se inicia el siguiente", async () => {
  const controller = new AbortController();
  let calls = 0;
  await assert.rejects(runAgentPipeline(input, async () => {
    calls += 1;
    controller.abort(new Error("cancelado por usuaria"));
    return "primero";
  }, controller.signal), /cancelado por usuaria/);
  assert.equal(calls, 1);
});
