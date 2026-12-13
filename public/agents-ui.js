(() => {
  const $ = (selector) => document.querySelector(selector);
  const state = $("#agentControlState");
  const message = $("#agentsControlMessage");
  const list = $("#agentsList");
  if (!state || !list) return;
  const labels = { paused: "EN PAUSA", authorized: "AUTORIZACIÓN REGISTRADA · MOTORES BLOQUEADOS", stopped: "DETENIDO" };
  async function request(path, options = {}) {
    const response = await fetch(path, { credentials: "same-origin", headers: { "Content-Type": "application/json" }, ...options });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "No se pudo completar la solicitud.");
    return data;
  }
  function render(data) {
    state.textContent = (labels[data.mode] || "EN PAUSA") + " · EJECUCIÓN REAL: DESHABILITADA";
    if (Array.isArray(data.agents)) {
      list.innerHTML = data.agents.map(agent => {
        const card = document.createElement("article");
        card.className = "agent-card";
        const title = document.createElement("strong");
        title.textContent = agent.name;
        const task = document.createElement("span");
        task.textContent = agent.task;
        const status = document.createElement("span");
        status.textContent = "Estado: " + agent.status;
        card.append(title, task, status);
        return card;
      }).map(node => { const wrapper = document.createElement("div"); wrapper.append(node); return wrapper.innerHTML; }).join("");
    }
  }
  async function refresh() {
    try { render(await request("/api/agents/status")); }
    catch (error) { state.textContent = error.message; }
  }
  async function command(value) {
    message.textContent = "Procesando " + value + "…";
    try {
      const data = await request("/api/agents/control", { method: "POST", body: JSON.stringify({ command: value }) });
      message.textContent = data.message;
      await refresh();
    } catch (error) { message.textContent = error.message; }
  }
  $("#agentsStart")?.addEventListener("click", () => command("INICIAR"));
  $("#agentsPause")?.addEventListener("click", () => command("PAUSAR"));
  $("#agentsStatus")?.addEventListener("click", () => command("ESTADO"));
  $("#agentsStop")?.addEventListener("click", () => command("DETENER"));
  refresh();
})();