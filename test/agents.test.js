"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { AGENT_STEPS, validateAgentInput } = require("../agents/definitions");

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
  const result = validateAgentInput({
    company: " Empresa ",
    program: " Programa ",
    assets: "example.com y subdominios indicados",
    policy: "Política oficial y reglas de alcance del programa",
    material: "Observación manual"
  });
  assert.equal(result.ok, true);
  assert.equal(result.value.company, "Empresa");
});
