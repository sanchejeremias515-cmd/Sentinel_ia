const $ = (selector) => document.querySelector(selector);
const loginView = $("#loginView");
const appView = $("#appView");
const logoutButton = $("#logout");
let dashboard = { investigations: [], findings: [], activities: [] };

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
  renderActivities();
  $("#investigationList").innerHTML = investigations.length ? investigations.map(item => `
    <article class="item"><div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.target)} · ${escapeHtml(item.program || "Sin programa indicado")}</p><p>${escapeHtml(item.scope || "Sin notas de alcance")}</p><span class="tag">AUTORIZACIÓN DECLARADA</span></div><div class="item-actions"><button class="danger" data-delete-investigation="${escapeHtml(item.id)}">Eliminar</button></div></article>`).join("") : '<p class="empty">Todavía no hay investigaciones. Registrá un activo autorizado para comenzar.</p>';
  $("#findingInvestigation").innerHTML = '<option value="">Seleccionar investigación</option>' + investigations.map(item => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.title)} — ${escapeHtml(item.target)}</option>`).join("");
  $("#findingList").innerHTML = findings.length ? findings.map(item => {
    const parent = investigations.find(inv => inv.id === item.investigationId);
    return `<article class="item"><div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(parent?.target || "Activo eliminado")} · ${escapeHtml(item.severity)}</p><p>${escapeHtml(item.description)}</p><span class="tag">BORRADOR · REVISAR EVIDENCIA</span></div><div class="item-actions"><button class="danger" data-delete-finding="${escapeHtml(item.id)}">Eliminar</button><button class="primary" data-report="${escapeHtml(item.id)}">Exportar informe</button>${parent?.program?.match(/@([a-z0-9_-]+)/i) && item.evidence?.trim().length >= 30 ? `<button class="primary" data-send-h1="${escapeHtml(item.id)}">Enviar a HackerOne</button>` : ""}</div></article>`;
  }).join("") : '<p class="empty">Los hallazgos que registres aparecerán aquí.</p>';
}
function renderActivities() {
  const items = dashboard.activities || [];
  const received = items.reduce((sum, item) => sum + (Number(item.paidAmount) || 0), 0);
  const pending = items.reduce((sum, item) => sum + (item.status === "accepted" ? Math.max(0, (Number(item.rewardAmount) || 0) - (Number(item.paidAmount) || 0)) : 0), 0);
  $("#incomeReceived").textContent = "$" + received.toFixed(2);
  $("#incomePending").textContent = "$" + pending.toFixed(2);
  $("#activityCount").textContent = items.length;
  const labels = { pending: "Pendiente", submitted: "Enviado", accepted: "Aceptado" };
  $("#activityList").innerHTML = items.length ? items.map(item => `
    <article class="item"><div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.program || "Sin programa indicado")} · ${labels[item.status] || "Pendiente"}</p><p>Recompensa confirmada: USD ${(Number(item.rewardAmount) || 0).toFixed(2)} · Recibido en PayPal: USD ${(Number(item.paidAmount) || 0).toFixed(2)}</p><p>${escapeHtml(item.receivedDate ? "Fecha de recepción: " + item.receivedDate : "Sin fecha de recepción")} ${item.notes ? "· " + escapeHtml(item.notes) : ""}</p></div><div class="item-actions"><button class="danger" data-delete-activity="${escapeHtml(item.id)}">Eliminar</button></div></article>`).join("") : '<p class="empty">Todavía no hay actividades registradas.</p>';
}
function renderOpportunityReports(items) {
  const list = $("#opportunityReportList");
  if (!list) return;
  list.innerHTML = items.length ? items.map(item => `
    <article class="item"><div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.program)} · ${escapeHtml(item.status)}</p><p>${escapeHtml(item.content)}</p><p><a class="primary" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">Abrir programa oficial</a></p></div></article>`).join("") : '<p class="empty">Todavía no hay informes generados.</p>';
}
async function loadOpportunityReports() {
  try {
    const data = await api("/api/opportunity-reports");
    renderOpportunityReports(data.reports || []);
  } catch (error) {
    message("#opportunityReportMessage", error.message, true);
  }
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
$("#activityForm").addEventListener("submit", async event => {
  event.preventDefault();
  const formElement = event.currentTarget;
  const payload = Object.fromEntries(new FormData(formElement).entries());
  try {
    await api("/api/activities", { method: "POST", body: JSON.stringify(payload) });
    formElement.reset();
    formElement.elements.rewardAmount.value = "0";
    formElement.elements.paidAmount.value = "0";
    message("#activityMessage", "Actividad guardada.");
    await refresh();
  } catch (error) { message("#activityMessage", error.message, true); }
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
  const activityId = event.target.dataset.deleteActivity;
  const sendHackerOneId = event.target.dataset.sendH1;
  if (investigationId && confirm("¿Eliminar esta investigación y sus hallazgos?")) {
    await api("/api/investigations/" + encodeURIComponent(investigationId), { method: "DELETE" });
    await refresh();
  }
  if (findingId && confirm("¿Eliminar este hallazgo?")) {
    await api("/api/findings/" + encodeURIComponent(findingId), { method: "DELETE" });
    await refresh();
  }
  if (activityId && confirm("¿Eliminar esta actividad del historial?")) {
    await api("/api/activities/" + encodeURIComponent(activityId), { method: "DELETE" });
    await refresh();
  }
  if (reportId) exportReport(reportId);
  if (sendHackerOneId) {
    const finding = dashboard.findings.find(item => item.id === sendHackerOneId);
    const investigation = dashboard.investigations.find(item => item.id === finding?.investigationId);
    if (!finding || !investigation) return;
    const approved = confirm("ÚLTIMA REVISIÓN ANTES DE ENVIAR\\n\\n¿Confirmás que esta vulnerabilidad fue comprobada por vos, que la evidencia es real y que el activo y la técnica están autorizados por el programa?\\n\\nSe enviará ahora a HackerOne como reporte real. Esta acción no se puede deshacer.");
    if (!approved) return;
    const second = confirm("Confirmación final: enviar «" + finding.title + "» al programa " + investigation.program + "?");
    if (!second) return;
    const approvalPhrase = prompt("Para confirmar el envío real, escribí exactamente: ENVIAR A HACKERONE");
    if (approvalPhrase !== "ENVIAR A HACKERONE") { alert("Envío cancelado. No se envió el informe."); return; }
    const button = event.target;
    button.disabled = true;
    button.textContent = "Enviando…";
    try {
      const data = await api("/api/hackerone/reports", { method: "POST", body: JSON.stringify({ findingId: sendHackerOneId, confirmedReal: true, authorization: true, approvalPhrase }) });
      button.textContent = "Enviado · #" + data.submission.hackeroneReportId;
      alert(data.message + "\\nID del reporte: " + data.submission.hackeroneReportId);
    } catch (error) {
      button.disabled = false;
      button.textContent = "Enviar a HackerOne";
      alert(error.message);
    }
  }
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


$("#generateOpportunityReports").addEventListener("click", async () => {
  const button = $("#generateOpportunityReports");
  button.disabled = true;
  button.textContent = "Generando…";
  message("#opportunityReportMessage", "Consultando programas disponibles y preparando las fichas…");
  try {
    const data = await api("/api/opportunity-reports/generate", { method: "POST", body: "{}" });
    renderOpportunityReports(data.reports || []);
    message("#opportunityReportMessage", "Se guardaron " + data.count + " informes preliminares. Revisá cada política antes de investigar.");
  } catch (error) {
    message("#opportunityReportMessage", error.message, true);
  } finally {
    button.disabled = false;
    button.textContent = "Generar 3 informes ahora";
  }
});

api("/api/session").then(async () => { showApp(true); await refresh(); await loadOpportunityReports(); }).catch(() => showApp(false));

// Selección por tandas: 34 oportunidades de prioridad baja, 2 media y 3 alta.
let hackerOnePage = 1;
const BATCH_QUOTAS = { low: 34, medium: 2, high: 3 };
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
function priorityBand(item) {
  const score = programPriority(item);
  if (score >= 6) return "high";
  if (score >= 4) return "medium";
  return "low";
}
function buildOpportunityBatch(items) {
  const eligible = items.filter(item => item.offersBounties);
  const groups = {
    low: eligible.filter(item => priorityBand(item) === "low").sort((a, b) => programPriority(b) - programPriority(a) || a.name.localeCompare(b.name)),
    medium: eligible.filter(item => priorityBand(item) === "medium").sort((a, b) => programPriority(b) - programPriority(a) || a.name.localeCompare(b.name)),
    high: eligible.filter(item => priorityBand(item) === "high").sort((a, b) => programPriority(b) - programPriority(a) || a.name.localeCompare(b.name))
  };
  const selected = [
    ...groups.low.slice(0, BATCH_QUOTAS.low).map(item => ({ ...item, batchBand: "low" })),
    ...groups.medium.slice(0, BATCH_QUOTAS.medium).map(item => ({ ...item, batchBand: "medium" })),
    ...groups.high.slice(0, BATCH_QUOTAS.high).map(item => ({ ...item, batchBand: "high" }))
  ];
  return { selected, available: { low: groups.low.length, medium: groups.medium.length, high: groups.high.length } };
}
function renderPrograms() {
  const query = $("#programSearch").value.trim().toLowerCase();
  const bountyOnly = $("#bountyOnly").checked;
  const filtered = hackerOnePrograms.filter(item =>
    (!bountyOnly || item.offersBounties) &&
    (item.name.toLowerCase().includes(query) || item.handle.toLowerCase().includes(query))
  );
  const batch = buildOpportunityBatch(hackerOnePrograms);
  const selectedHandles = new Set(batch.selected.map(item => item.handle));
  const summary = $("#opportunityBatchSummary");
  if (summary) {
    const count = band => batch.selected.filter(item => item.batchBand === band).length;
    summary.textContent = "Tanda actual: " + count("low") + "/34 bajas · " + count("medium") + "/2 medias · " + count("high") + "/3 altas · " + batch.selected.length + "/39 total. Disponibles con recompensa: " + batch.available.low + " bajas, " + batch.available.medium + " medias y " + batch.available.high + " altas.";
  }
  const ordered = filtered.sort((a, b) => {
    const order = { high: 0, medium: 1, low: 2 };
    return order[priorityBand(a)] - order[priorityBand(b)] || programPriority(b) - programPriority(a) || a.name.localeCompare(b.name);
  });
  $("#programList").innerHTML = ordered.length ? ordered.map(item => {
    const band = priorityBand(item);
    const label = band === "high" ? "Prioridad alta" : band === "medium" ? "Prioridad media" : "Prioridad baja";
    const inBatch = selectedHandles.has(item.handle);
    return '<article class="item"><div><h3>' + escapeHtml(item.name) + '</h3><p>@' + escapeHtml(item.handle) + ' · ' + escapeHtml(item.submissionState || item.state || "Estado no informado") + '</p><p>' +
      (item.offersBounties ? "Ofrece recompensas; importe no confirmado por esta consulta" : "Sin recompensa indicada") + ' · ' +
      (item.openScope ? "Alcance abierto" : "Alcance no marcado como abierto") + ' · ' +
      (item.safeHarbor ? "Safe Harbor indicado" : "Safe Harbor no indicado") + '</p><span class="tag">' + label + (inBatch ? " · INCLUIDO EN TANDA" : "") + ' · validar reglas oficiales</span></div><div class="item-actions"><a class="primary" href="' +
      escapeHtml(item.url) + '" target="_blank" rel="noopener noreferrer">Ver programa</a><button type="button" data-prepare-program="' + escapeHtml(item.handle) + '" data-program-name="' + escapeHtml(item.name) + '">Preparar análisis</button></div></article>';
  }).join("") : '<p class="empty">No hay programas que coincidan con esos filtros.</p>';
}
const batchSummary = document.createElement("p");
batchSummary.id = "opportunityBatchSummary";
batchSummary.className = "inline-message";
const programListNode = $("#programList");
if (programListNode && !$("#opportunityBatchSummary")) programListNode.parentNode.insertBefore(batchSummary, programListNode);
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
  message("#agentMessage", "Programa seleccionado. Abrí «Ver programa», verificá que podés participar y copiá el scope y la política oficial. SENTINEL no probará el objetivo automáticamente.");
});


// Botones Pegar para los campos de texto: leen el portapapeles solo al tocar el botón.
document.querySelectorAll("textarea").forEach((field, index) => {
  if (field.dataset.pasteReady) return;
  field.dataset.pasteReady = "true";
  const tools = document.createElement("div");
  tools.className = "paste-tools";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "paste-btn";
  button.textContent = "▣ Pegar";
  const hint = document.createElement("span");
  hint.className = "paste-hint";
  button.addEventListener("click", async () => {
    try {
      if (!navigator.clipboard || !navigator.clipboard.readText) throw new Error("clipboard");
      const copied = await navigator.clipboard.readText();
      if (!copied) { hint.textContent = "El portapapeles está vacío."; return; }
      const start = field.selectionStart ?? field.value.length;
      const end = field.selectionEnd ?? start;
      field.setRangeText(copied, start, end, "end");
      field.dispatchEvent(new Event("input", { bubbles: true }));
      hint.textContent = "Texto pegado.";
    } catch {
      hint.textContent = "Si no se habilita, mantené presionado el campo y elegí Pegar.";
      field.focus();
    }
  });
  tools.append(button, hint);
  field.insertAdjacentElement("afterend", tools);
});
