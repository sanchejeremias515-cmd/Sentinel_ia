(() => {
  const $ = (selector) => document.querySelector(selector);
  const state = $("#agentControlState");
  const message = $("#agentsControlMessage");
  const list = $("#agentsList");
  if (!state || !list) return;
  const labels = { paused: "EN PAUSA", authorized: "AUTORIZADO · ESPERANDO TAREA", stopped: "DETENIDO" };
  async function request(path, options = {}) {
    const response = await fetch(path, { credentials: "same-origin", headers: { "Content-Type": "application/json" }, ...options });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "No se pudo completar la solicitud.");
    return data;
  }
  function render(data) {
    state.textContent = (labels[data.mode] || "EN PAUSA") + (data.running ? " · ANÁLISIS EN CURSO" : " · PRUEBAS A OBJETIVOS Y ENVÍOS DESHABILITADOS");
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
  function renderJob(job) {
    const results = $("#agentJobResults");
    if (!results || !job) return;
    results.replaceChildren();
    const heading = document.createElement("h3");
    heading.textContent = "Último informe · " + job.company + " · " + job.program;
    results.append(heading);
    const status = document.createElement("p");
    status.textContent = "Estado: borrador pendiente de revisión humana. No enviado.";
    results.append(status);
    for (const agent of job.outputs || []) {
      const article = document.createElement("article");
      article.className = "agent-card";
      const title = document.createElement("strong");
      title.textContent = agent.name;
      const output = document.createElement("pre");
      output.style.whiteSpace = "pre-wrap";
      output.textContent = agent.result;
      article.append(title, output);
      results.append(article);
    }
  }
  async function refresh() {
    try {
      render(await request("/api/agents/status"));
      const data = await request("/api/agents/jobs");
      if (data.jobs?.length && !$("#agentJobResults")?.children.length) renderJob(data.jobs[0]);
    } catch (error) { state.textContent = error.message; }
  }
  async function command(value) {
    message.textContent = "Procesando " + value + "…";
    try {
      const data = await request("/api/agents/control", { method: "POST", body: JSON.stringify({ command: value }) });
      message.textContent = data.message;
      await refresh();
      return data;
    } catch (error) { message.textContent = error.message; throw error; }
  }
  $("#agentsJobForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = $("#agentsRunJob");
    const results = $("#agentJobResults");
    button.disabled = true;
    results.textContent = "Autorizando y ejecutando los agentes en secuencia…";
    try {
      await command("INICIAR");
      const data = await request("/api/agents/run", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(form).entries())) });
      renderJob(data.job);
      message.textContent = data.message;
      await refresh();
    } catch (error) { results.textContent = error.message; }
    finally { button.disabled = false; }
  });
  $("#agentsStart")?.addEventListener("click", () => command("INICIAR"));
  $("#agentsPause")?.addEventListener("click", () => command("PAUSAR"));
  $("#agentsStatus")?.addEventListener("click", () => command("ESTADO"));
  $("#agentsStop")?.addEventListener("click", () => command("DETENER"));
  refresh();
})();