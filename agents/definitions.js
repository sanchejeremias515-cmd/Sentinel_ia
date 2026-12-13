"use strict";

const AGENT_STEPS = Object.freeze([
  Object.freeze({ id: "analyst", name: "BOT ANALISTA", instruction: "Analizá únicamente el texto de programa y política aportado. Separá empresa/programa, estado, alcance permitido, exclusiones, límites, requisitos de reporte y datos faltantes. No afirmes haber verificado fuentes externas. Marcá explícitamente cada dato no confirmado." }),
  Object.freeze({ id: "researcher", name: "BOT INVESTIGADOR", instruction: "Analizá únicamente el material/evidencia que la usuaria pegó. No visites dominios, no envíes solicitudes HTTP, no escanees, no ejecutes código contra objetivos, no pruebes exploits y no inventes hallazgos. Diferenciá observaciones, hipótesis y evidencia comprobada. Si no hay evidencia suficiente, decilo." }),
  Object.freeze({ id: "writer", name: "BOT REDACTOR", instruction: "Redactá un borrador laboral claro y completo solo con datos aportados. Incluí título, resumen, activo, prerequisitos, pasos de reproducción SOLO si fueron aportados, resultado observado, resultado esperado, impacto sustentado, severidad razonada, evidencia, remediación y limitaciones. Usá 'No proporcionado / pendiente de verificar' donde falten datos. Nunca inventes evidencia ni impacto." }),
  Object.freeze({ id: "submitter", name: "BOT ENVIADOR", instruction: "Prepará un paquete de envío y checklist para revisión humana. NO envíes nada, no llames APIs de plataformas, no publiques ni compartas. Señalá campos faltantes, riesgos de scope y confirmaciones requeridas. La salida es solo un borrador pendiente de aprobación humana." })
]);

function validateAgentInput(input) {
  const value = {
    company: typeof input.company === "string" ? input.company.trim().slice(0, 160) : "",
    program: typeof input.program === "string" ? input.program.trim().slice(0, 160) : "",
    assets: typeof input.assets === "string" ? input.assets.trim().slice(0, 5000) : "",
    policy: typeof input.policy === "string" ? input.policy.trim().slice(0, 12000) : "",
    material: typeof input.material === "string" ? input.material.trim().slice(0, 12000) : ""
  };
  if (!value.company || !value.program || !value.assets || !value.policy) {
    return { ok: false, error: "Completá empresa, programa, activos autorizados y política oficial." };
  }
  if (value.assets.length < 10 || value.policy.length < 30) {
    return { ok: false, error: "El alcance y la política necesitan más información para un análisis responsable." };
  }
  return { ok: true, value };
}

module.exports = { AGENT_STEPS, validateAgentInput };
