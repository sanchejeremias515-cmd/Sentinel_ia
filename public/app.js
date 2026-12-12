const $ = (selector) => document.querySelector(selector);
const loginView = $("#loginView");
const appView = $("#appView");
const logoutButton = $("#logout");
let dashboard = { investigations: [], findings: [] };

async function api(url, options = {}) {
  const response = await fetch(url, { credentials: "same-origin", headers: { "Content-Type": "application/json", ...(options.headers || {}) }, ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Ocurrió un error.");
  return data;
}
function showApp(authenticated) {
  loginView.classList.toggle("hidden", authenticated);
  appView.classList.toggle("hidden", !authenticated);
  logoutButton.classList.toggle("hidden", !authenticated);
}
function message(selector, text, error = false) {
  const node = $(selector);
  node.textContent = text;
  node.style.color = error ? "var(--red)" : "var(--cyan)";
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}
function render() {
  const investigations = dashboard.investigations || [];
  const findings = dashboard.findings || [];
  $("#statInvestigations").textContent = investigations.length;
  $("#statFindings").textContent = findings.length;
  $("#statDrafts").textContent = findings.filter(item => item.status === "draft").length;
  $("#investigationList").innerHTML = investigations.length ? investigations.map(item => `
    <article class="item"><div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.target)} · ${escapeHtml(item.program || "Sin programa indicado")}</p><p>${escapeHtml(item.scope || "Sin notas de alcance")}</p><span class="tag">AUTORIZACIÓN DECLARADA</span></div><div class="item-actions"><button class="danger" data-delete-investigation="${escapeHtml(item.id)}">Eliminar</button></div></article>`).join("") : '<p class="empty">Todavía no hay investigaciones. Registrá un activo autorizado para comenzar.</p>';
  $("#findingInvestigation").innerHTML = '<option value="">Seleccionar investigación</option>' + investigations.map(item => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.title)} — ${escapeHtml(item.target)}</option>`).join("");
  $("#findingList").innerHTML = findings.length ? findings.map(item => {
    const parent = investigations.find(inv => inv.id === item.investigationId);
    return `<article class="item"><div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(parent?.target || "Activo eliminado")} · ${escapeHtml(item.severity)}</p><p>${escapeHtml(item.description)}</p><span class="tag">BORRADOR · REVISAR EVIDENCIA</span></div><div class="item-actions"><button class="danger" data-delete-finding="${escapeHtml(item.id)}">Eliminar</button><button class="primary" data-report="${escapeHtml(item.id)}">Exportar informe</button></div></article>`;
  }).join("") : '<p class="empty">Los hallazgos que registres aparecerán aquí.</p>';
}
async function refresh() {
  dashboard = await api("/api/dashboard");
  render();
}
$("#loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  message("#loginError", "");
  try {
    await api("/api/login", { method: "POST", body: JSON.stringify({ password: $("#password").value }) });
    $("#password").value = "";
    showApp(true);
    await refresh();
  } catch (error) { message("#loginError", error.message, true); }
});
logoutButton.addEventListener("click", async () => {
  await api("/api/logout", { method: "POST", body: "{}" }).catch(() => {});
  showApp(false);
});
$("#investigationForm").addEventListener("submit", async event => {
  event.preventDefault();
  const formElement = event.currentTarget;
  const form = new FormData(formElement);
  const payload = Object.fromEntries(form.entries());
  payload.authorization = form.get("authorization") === "on";
  try {
    await api("/api/investigations", { method: "POST", body: JSON.stringify(payload) });
    formElement.reset();
    message("#investigationMessage", "Investigación guardada.");
    await refresh();
  } catch (error) { message("#investigationMessage", error.message, true); }
});
$("#findingForm").addEventListener("submit", async event => {
  event.preventDefault();
  const formElement = event.currentTarget;
  const payload = Object.fromEntries(new FormData(formElement).entries());
  try {
    await api("/api/findings", { method: "POST", body: JSON.stringify(payload) });
    formElement.reset();
    message("#findingMessage", "Hallazgo guardado como borrador.");
    await refresh();
  } catch (error) { message("#findingMessage", error.message, true); }
});
$("#assistantForm").addEventListener("submit", async event => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button");
  const question = new FormData(event.currentTarget).get("question");
  button.disabled = true;
  button.textContent = "Consultando…";
  $("#assistantAnswer").classList.remove("hidden");
  $("#assistantAnswer").textContent = "Preparando respuesta…";
  try {
    const data = await api("/api/assistant", { method: "POST", body: JSON.stringify({ question }) });
    $("#assistantAnswer").textContent = data.answer;
  } catch (error) { $("#assistantAnswer").textContent = error.message; }
  finally { button.disabled = false; button.textContent = "Consultar asistente"; }
});
document.addEventListener("click", async event => {
  const investigationId = event.target.dataset.deleteInvestigation;
  const findingId = event.target.dataset.deleteFinding;
  const reportId = event.target.dataset.report;
  if (investigationId && confirm("¿Eliminar esta investigación y sus hallazgos?")) {
    await api("/api/investigations/" + encodeURIComponent(investigationId), { method: "DELETE" });
    await refresh();
  }
  if (findingId && confirm("¿Eliminar este hallazgo?")) {
    await api("/api/findings/" + encodeURIComponent(findingId), { method: "DELETE" });
    await refresh();
  }
  if (reportId) exportReport(reportId);
});
function exportReport(id) {
  const finding = dashboard.findings.find(item => item.id === id);
  if (!finding) return;
  const investigation = dashboard.investigations.find(item => item.id === finding.investigationId);
  const report = [
    "# " + finding.title,
    "",
    "**Estado:** Borrador pendiente de validación",
    "**Severidad propuesta:** " + finding.severity,
    "**Programa:** " + (investigation?.program || "No indicado"),
    "**Activo:** " + (investigation?.target || "No indicado"),
    "",
    "## Resumen y descripción",
    finding.description,
    "",
    "## Alcance declarado",
    investigation?.scope || "No especificado",
    "",
    "## Evidencia y pasos de reproducción",
    finding.evidence || "Pendiente de completar con evidencia segura y reproducible.",
    "",
    "## Remediación sugerida",
    finding.remediation || "Pendiente de completar.",
    "",
    "---",
    "Generado por SENTINEL AI. Revisar autorización, alcance, evidencia e impacto antes de enviar. No constituye una confirmación automática de vulnerabilidad."
  ].join("\n");
  const blob = new Blob([report], { type: "text/markdown;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "sentinel-informe-" + id.slice(0, 8) + ".md";
  link.click();
  URL.revokeObjectURL(link.href);
}

let hackerOnePrograms = [];
function renderPrograms() {
  const query = $("#programSearch").value.trim().toLowerCase();
  const bountyOnly = $("#bountyOnly").checked;
  const items = hackerOnePrograms.filter(item =>
    (!bountyOnly || item.offersBounties) &&
    (item.name.toLowerCase().includes(query) || item.handle.toLowerCase().includes(query))
  );
  $("#programList").innerHTML = items.length ? items.map(item =>
    '<article class="item"><div><h3>' + escapeHtml(item.name) + '</h3><p>@' + escapeHtml(item.handle) + ' · ' + escapeHtml(item.submissionState || item.state || "Estado no informado") + '</p><p>' +
    (item.offersBounties ? "Ofrece recompensas según la API" : "Sin recompensa indicada") + ' · ' +
    (item.openScope ? "Alcance abierto" : "Alcance no marcado como abierto") +
    '</p><span class="tag">REVISAR REGLAS ANTES DE PROBAR</span></div><div class="item-actions"><a class="primary" href="' +
    escapeHtml(item.url) + '" target="_blank" rel="noopener noreferrer">Ver programa</a></div></article>'
  ).join("") : '<p class="empty">No hay programas que coincidan con esos filtros.</p>';
}
$("#loadPrograms").addEventListener("click", async () => {
  const button = $("#loadPrograms");
  button.disabled = true;
  button.textContent = "Consultando…";
  message("#programMessage", "Consultando la API oficial de HackerOne…");
  try {
    const data = await api("/api/hackerone/programs");
    hackerOnePrograms = data.programs || [];
    renderPrograms();
    message("#programMessage", "Se recibieron " + hackerOnePrograms.length + " programas. Página " + data.page + ".");
  } catch (error) {
    message("#programMessage", error.message, true);
    $("#programList").innerHTML = '<p class="empty">No se pudieron cargar los programas.</p>';
  } finally {
    button.disabled = false;
    button.textContent = "Consultar programas";
  }
});
$("#programSearch").addEventListener("input", renderPrograms);
$("#bountyOnly").addEventListener("change", renderPrograms);

api("/api/session").then(async () => { showApp(true); await refresh(); }).catch(() => showApp(false));

// Flujo de oportunidades: paginación, priorización orientativa y preparación del análisis.
let hackerOnePage = 1;
function programPriority(item) {
  let score = 0;
  if (item.offersBounties) score += 3;
  if (item.safeHarbor) score += 2;
  if (item.openScope) score += 1;
  if (item.fastPayments) score += 1;
  const state = String(item.submissionState || item.state || "").toLowerCase();
  if (state.includes("open") || state.includes("active")) score += 1;
  return score;
}
renderPrograms = function() {
  const query = $("#programSearch").value.trim().toLowerCase();
  const bountyOnly = $("#bountyOnly").checked;
  const items = hackerOnePrograms.filter(item =>
    (!bountyOnly || item.offersBounties) &&
    (item.name.toLowerCase().includes(query) || item.handle.toLowerCase().includes(query))
  ).sort((a, b) => programPriority(b) - programPriority(a) || a.name.localeCompare(b.name));
  $("#programList").innerHTML = items.length ? items.map(item => {
    const priority = programPriority(item);
    const label = priority >= 6 ? "Prioridad sugerida alta" : priority >= 4 ? "Prioridad sugerida media" : "Revisar condiciones";
    return '<article class="item"><div><h3>' + escapeHtml(item.name) + '</h3><p>@' + escapeHtml(item.handle) + ' · ' + escapeHtml(item.submissionState || item.state || "Estado no informado") + '</p><p>' +
      (item.offersBounties ? "Ofrece recompensas según la API" : "Sin recompensa indicada") + ' · ' +
      (item.openScope ? "Alcance abierto" : "Alcance no marcado como abierto") + ' · ' +
      (item.safeHarbor ? "Safe Harbor indicado" : "Safe Harbor no indicado") + '</p><span class="tag">' + label + ' · confirmar reglas oficiales</span></div><div class="item-actions"><a class="primary" href="' +
      escapeHtml(item.url) + '" target="_blank" rel="noopener noreferrer">Ver programa</a><button type="button" data-prepare-program="' + escapeHtml(item.handle) + '" data-program-name="' + escapeHtml(item.name) + '">Preparar análisis</button></div></article>';
  }).join("") : '<p class="empty">No hay programas que coincidan con esos filtros.</p>';
};
$("#loadPrograms").addEventListener("click", () => { hackerOnePage = 1; $("#nextPrograms").classList.remove("hidden"); });
$("#nextPrograms").addEventListener("click", async () => {
  const button = $("#nextPrograms");
  button.disabled = true;
  button.textContent = "Cargando…";
  try {
    const nextPage = hackerOnePage + 1;
    const data = await api("/api/hackerone/programs?page=" + nextPage);
    const known = new Set(hackerOnePrograms.map(item => item.handle));
    const fresh = (data.programs || []).filter(item => !known.has(item.handle));
    hackerOnePrograms = hackerOnePrograms.concat(fresh);
    hackerOnePage = nextPage;
    renderPrograms();
    message("#programMessage", "Página " + hackerOnePage + ": se agregaron " + fresh.length + " programas nuevos.");
    if (!fresh.length || fresh.length < 100) button.classList.add("hidden");
  } catch (error) {
    message("#programMessage", error.message, true);
  } finally {
    button.disabled = false;
    button.textContent = "Cargar siguiente página";
  }
});
document.addEventListener("click", event => {
  const handle = event.target.dataset.prepareProgram;
  if (!handle) return;
  const item = hackerOnePrograms.find(program => program.handle === handle);
  if (!item) return;
  const form = $("#agentForm");
  form.elements.company.value = item.name;
  form.elements.program.value = "HackerOne — " + item.name + " (@" + item.handle + ")";
  form.elements.assets.value = "";
  form.elements.policy.value = "";
  form.elements.material.value = "";
  form.elements.authorization.checked = false;
  $("#agent").scrollIntoView({ behavior: "smooth", block: "start" });
  message("#agentMessage", "Programa seleccionado. Abrí «Ver programa», comprobá que podés participar y copiá aquí el scope y la política oficial. SENTINEL no probará el objetivo automáticamente.");
});
