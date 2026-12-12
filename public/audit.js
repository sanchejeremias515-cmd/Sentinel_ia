(() => {
  const checks = [
    { id:"login", title:"Inicio de sesión", items:[
      "La cuenta usa una contraseña única y robusta.",
      "La autenticación multifactor está disponible y activada si la cuenta lo permite.",
      "Los avisos de inicio de sesión y actividad se revisan."
    ]},
    { id:"recovery", title:"Recuperación de cuenta", items:[
      "El correo de recuperación pertenece al titular y está protegido.",
      "Los métodos de recuperación y los dispositivos de confianza son reconocidos.",
      "No se comparten códigos de recuperación ni enlaces de restablecimiento."
    ]},
    { id:"sessions", title:"Sesiones", items:[
      "La lista de sesiones/dispositivos activos se revisó desde la configuración oficial.",
      "Las sesiones que no reconozco se cerraron desde la interfaz oficial.",
      "Al terminar, se cerró sesión en dispositivos compartidos."
    ]},
    { id:"permissions", title:"Permisos", items:[
      "Los miembros y administradores del espacio son conocidos y necesarios.",
      "Los proyectos y documentos tienen acceso limitado a quienes corresponde.",
      "No se probaron permisos usando cuentas ni datos de otras personas."
    ]},
    { id:"exposure", title:"Exposición de información", items:[
      "Los documentos y archivos del proyecto no contienen secretos ni datos personales innecesarios.",
      "Los enlaces compartidos se revisaron desde la interfaz y solo se comparten con destinatarios previstos.",
      "Las capturas y evidencias se redactaron para ocultar datos sensibles."
    ]}
  ];
  const section = document.createElement("section");
  section.id = "basecamp-audit";
  section.className = "panel";
  section.innerHTML = '<div class="panel-head"><div><span class="eyebrow">REVISIÓN MANUAL · SIN ESCANEO</span><h2>Auditoría guiada de Basecamp</h2></div><span class="ai-tag">Cuenta propia</span></div><p class="muted">Lista de comprobación para revisar tu propia cuenta desde las opciones oficiales de Basecamp. No realiza conexiones, solicitudes ni pruebas automáticas contra Basecamp. Elegí el estado según lo que verificaste realmente.</p><div id="basecampAuditChecks"></div><label class="wide">Notas de auditoría<textarea id="basecampAuditNotes" rows="3" placeholder="Anotá observaciones sin incluir contraseñas, códigos ni datos personales."></textarea></label><div class="audit-actions"><button class="primary" id="saveBasecampAudit" type="button">Guardar revisión en este dispositivo</button><button id="exportBasecampAudit" type="button">Exportar resumen JSON</button><button id="exportBasecampAuditReport" type="button">Generar informe</button><span id="basecampAuditStatus" class="inline-message" aria-live="polite"></span></div>';
  const anchor = document.querySelector("#programs");
  if (anchor) anchor.parentNode.insertBefore(section, anchor);
  const host = document.querySelector("#basecampAuditChecks");
  if (!host) return;
  const key = "sentinel-basecamp-audit-v1";
  const statuses = ["Sin revisar","Correcto","Requiere atención","No aplica"];
  const load = () => { try { return JSON.parse(localStorage.getItem(key) || "{}"); } catch { return {}; } };
  let data = load();
  function render() {
    host.innerHTML = checks.map(group => '<div class="audit-group"><h3>'+group.title+'</h3>'+group.items.map((item,i) => {
      const id = group.id+"-"+i;
      const value = data[id]?.status || "Sin revisar";
      return '<div class="audit-item"><label for="audit-'+id+'">'+item+'</label><select id="audit-'+id+'" data-audit-id="'+id+'">'+statuses.map(s=>'<option '+(s===value?'selected':'')+'>'+s+'</option>').join("")+'</select></div>';
    }).join("")+'</div>').join("");
    document.querySelector("#basecampAuditNotes").value = data.notes || "";
  }
  function collect() {
    document.querySelectorAll("[data-audit-id]").forEach(el => { data[el.dataset.auditId] = {status:el.value}; });
    data.notes = document.querySelector("#basecampAuditNotes").value.slice(0,3000);
    data.updatedAt = new Date().toISOString();
    return data;
  }
  function summary() {
    const current = collect();
    const counts = Object.fromEntries(statuses.map(s=>[s,0]));
    Object.values(current).forEach(v=>{ if(v && counts[v.status] !== undefined) counts[v.status]++; });
    return { product:"Basecamp", mode:"Revisión manual de cuenta propia; sin escaneo ni pruebas automáticas", updatedAt:current.updatedAt, counts, checks:checks.map(g=>({category:g.title,items:g.items.map((label,i)=>({label,status:current[g.id+"-"+i]?.status || "Sin revisar"}))})), notes:current.notes || "" };
  }
  render();
  host.addEventListener("change", e=>{ if(e.target.matches("[data-audit-id]")) data[e.target.dataset.auditId]={status:e.target.value}; });
  document.querySelector("#saveBasecampAudit").addEventListener("click",()=>{
    try { localStorage.setItem(key,JSON.stringify(collect())); document.querySelector("#basecampAuditStatus").textContent="Revisión guardada en este dispositivo."; }
    catch { document.querySelector("#basecampAuditStatus").textContent="No se pudo guardar en este dispositivo."; }
  });
  document.querySelector("#exportBasecampAudit").addEventListener("click",()=>{
    const blob = new Blob([JSON.stringify(summary(),null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download="sentinel-basecamp-audit.json"; a.click(); URL.revokeObjectURL(url);
  });

  document.querySelector("#exportBasecampAuditReport").addEventListener("click",()=>{
    const report = summary();
    const lines = [
      "# Informe de revisión manual de seguridad — Basecamp",
      "",
      "**Proyecto:** SENTINEL AI — Laboratorio",
      "**Fecha:** " + new Date(report.updatedAt).toLocaleString("es-AR"),
      "**Modalidad:** " + report.mode,
      "",
      "> Registro de comprobaciones manuales. No es un escaneo ni demuestra por sí solo una vulnerabilidad. No enviar como hallazgo sin evidencia reproducible e impacto confirmado.",
      "",
      "## Resumen",
      "- Correcto: " + report.counts["Correcto"],
      "- Requiere atención: " + report.counts["Requiere atención"],
      "- Sin revisar: " + report.counts["Sin revisar"],
      "- No aplica: " + report.counts["No aplica"],
      "",
      "## Comprobaciones"
    ];
    report.checks.forEach(group=>{
      lines.push("", "### " + group.category);
      group.items.forEach(item=>lines.push("- [" + item.status + "] " + item.label));
    });
    lines.push("", "## Observaciones", report.notes || "No se agregaron observaciones.", "",
      "## Próximos pasos",
      "- Investigar manualmente los puntos marcados «Requiere atención».",
      "- Usar únicamente la cuenta propia y redactar datos sensibles.",
      "- Confirmar alcance y reglas vigentes antes de cualquier prueba.",
      "- No declarar una vulnerabilidad ni asignar gravedad sin evidencia e impacto demostrados.",
      "",
      "## Limitaciones",
      "Esta revisión no envía solicitudes de prueba a Basecamp. El programa prohíbe escaneos automatizados y ataques automatizados.",
      "",
      "Generado por SENTINEL AI. Requiere revisión humana antes de compartirlo."
    );
    const blob = new Blob([lines.join("\\n")],{type:"text/markdown;charset=utf-8"});
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");
    a.href=url;
    a.download="sentinel-basecamp-informe-revision.md";
    a.click();
    URL.revokeObjectURL(url);
    document.querySelector("#basecampAuditStatus").textContent="Informe generado. Revisalo antes de compartirlo.";
  });
})();