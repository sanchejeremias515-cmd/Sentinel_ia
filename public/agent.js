
(() => {
  const form = document.querySelector("#agentForm");
  if (!form) return;
  let latestReport = "";
  const button = document.querySelector("#runAgent");
  const output = document.querySelector("#agentReport");
  const status = document.querySelector("#agentMessage");
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    values.authorization = new FormData(form).get("authorization") === "on";
    button.disabled = true;
    button.textContent = "Analizando reglas y material…";
    status.textContent = "No se está contactando al sitio objetivo.";
    output.classList.remove("hidden");
    output.textContent = "Preparando análisis…";
    document.querySelector("#downloadAgentReport").classList.add("hidden");
    try {
      const response = await fetch("/api/agent/research", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "No se pudo realizar el análisis.");
      latestReport = data.report;
      output.textContent = data.report + "\\n\\n---\\n" + data.disclaimer;
      document.querySelector("#downloadAgentReport").classList.remove("hidden");
      status.textContent = "Informe borrador generado. Revisá cada conclusión y evidencia.";
    } catch (error) {
      output.textContent = error.message;
      status.textContent = "No se generó ningún informe.";
    } finally {
      button.disabled = false;
      button.textContent = "Analizar programa y material";
    }
  });
  document.querySelector("#downloadAgentReport").addEventListener("click", () => {
    if (!latestReport) return;
    const blob = new Blob([latestReport + "\\n\\n---\\nBorrador generado por SENTINEL AI. Requiere validación humana. No se visitó ni probó el objetivo."], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sentinel-investigacion-" + new Date().toISOString().slice(0,10) + ".md";
    link.click();
    URL.revokeObjectURL(url);
  });
})();
