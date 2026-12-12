const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

loadEnvFile();
const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, "data"));
const DB_FILE = path.join(DATA_DIR, "sentinel.json");
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const SESSION_SECRET = process.env.SESSION_SECRET || "";
const SESSION_TTL = 12 * 60 * 60 * 1000;
const sessions = new Map();
const loginAttempts = new Map();

if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12) {
  throw new Error("Configuración insegura: ADMIN_PASSWORD debe tener al menos 12 caracteres.");
}
if (!SESSION_SECRET || SESSION_SECRET.length < 32) {
  throw new Error("Configuración insegura: SESSION_SECRET debe tener al menos 32 caracteres.");
}

fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(DB_FILE)) {
  fs.writeFileSync(DB_FILE, JSON.stringify({ investigations: [], findings: [], activities: [] }, null, 2));
}

function loadEnvFile() {
  const file = path.join(__dirname, ".env");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
}

function readStore() {
  try {
    const value = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    return { investigations: Array.isArray(value.investigations) ? value.investigations : [], findings: Array.isArray(value.findings) ? value.findings : [], activities: Array.isArray(value.activities) ? value.activities : [], opportunityReports: Array.isArray(value.opportunityReports) ? value.opportunityReports : [] };
  } catch {
    return { investigations: [], findings: [], activities: [], opportunityReports: [] };
  }
}
function writeStore(data) {
  const temp = DB_FILE + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(temp, DB_FILE);
}
function json(res, status, body, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", chunk => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error("El cuerpo supera el límite de 1 MB."));
        req.destroy();
      }
    });
    req.on("end", () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch { reject(new Error("JSON inválido.")); }
    });
    req.on("error", reject);
  });
}
function safeEqual(a, b) {
  const aa = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
function makeToken() {
  return crypto.randomBytes(32).toString("hex");
}
function sessionKey(token) {
  return crypto.createHmac("sha256", SESSION_SECRET).update(token).digest("hex");
}
function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    const host = req.headers["x-forwarded-host"] || req.headers.host;
    return Boolean(host) && parsed.host.toLowerCase() === String(host).toLowerCase();
  } catch { return false; }
}
function cookieValue(req, name) {
  const header = req.headers.cookie || "";
  const item = header.split(";").map(v => v.trim()).find(v => v.startsWith(name + "="));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : "";
}
function getSession(req) {
  const token = cookieValue(req, "sentinel_session");
  const session = token ? sessions.get(sessionKey(token)) : null;
  if (!session || session.expires < Date.now()) {
    if (token) sessions.delete(sessionKey(token));
    return null;
  }
  session.expires = Date.now() + SESSION_TTL;
  return { token, session };
}
function requireAuth(req, res) {
  if (!getSession(req)) {
    json(res, 401, { error: "Iniciá sesión para continuar." });
    return false;
  }
  return true;
}
function clean(value, max = 5000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function id() { return crypto.randomUUID(); }
function safeText(value) {
  return String(value ?? "").replace(/[<>]/g, "");
}
function contentType(file) {
  return ({ ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml" })[path.extname(file)] || "application/octet-stream";
}

async function callGemini(instructions, input, maxOutputTokens) {
  const apiKey = process.env.GEMINI_API_KEY || "";
  if (!apiKey) throw new Error("Falta GEMINI_API_KEY.");
  const model = process.env.GEMINI_MODEL || "gemini-flash-latest";
  const endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: instructions }] },
      contents: [{ role: "user", parts: [{ text: input }] }],
      generationConfig: { maxOutputTokens }
    }),
    signal: AbortSignal.timeout(45000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload.error?.message || "Gemini no pudo completar la solicitud (HTTP " + response.status + ").";
    throw new Error(message);
  }
  const answer = (payload.candidates || [])
    .flatMap(candidate => candidate.content?.parts || [])
    .map(part => part.text || "")
    .join("\n")
    .trim();
  if (!answer) throw new Error("Gemini no devolvió una respuesta de texto.");
  return answer;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (req.method === "GET" && url.pathname === "/api/health") return json(res, 200, { ok: true, app: "SENTINEL AI" });

  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method) && !isSameOrigin(req)) {
    return json(res, 403, { error: "Solicitud rechazada por protección de origen." });
  }

  if (req.method === "POST" && url.pathname === "/api/login") {
    const ip = req.socket.remoteAddress || "unknown";
    const attempt = loginAttempts.get(ip) || { count: 0, until: 0 };
    if (attempt.until > Date.now()) return json(res, 429, { error: "Demasiados intentos. Esperá unos minutos." });
    try {
      const body = await readBody(req);
      if (!ADMIN_PASSWORD || !safeEqual(body.password || "", ADMIN_PASSWORD)) {
        attempt.count += 1;
        if (attempt.count >= 6) { attempt.until = Date.now() + 10 * 60 * 1000; attempt.count = 0; }
        loginAttempts.set(ip, attempt);
        return json(res, 401, { error: "Contraseña incorrecta." });
      }
      loginAttempts.delete(ip);
      const token = makeToken();
      sessions.set(sessionKey(token), { expires: Date.now() + SESSION_TTL });
      const secure = req.socket.encrypted || req.headers["x-forwarded-proto"] === "https" ? " Secure;" : "";
      return json(res, 200, { ok: true }, { "Set-Cookie": `sentinel_session=${encodeURIComponent(token)}; HttpOnly;${secure} SameSite=Strict; Path=/; Max-Age=43200` });
    } catch (error) { return json(res, 400, { error: error.message }); }
  }

  if (req.method === "POST" && url.pathname === "/api/logout") {
    const token = cookieValue(req, "sentinel_session");
    if (token) sessions.delete(sessionKey(token));
    const secure = req.socket.encrypted || req.headers["x-forwarded-proto"] === "https" ? " Secure;" : "";
    return json(res, 200, { ok: true }, { "Set-Cookie": "sentinel_session=; HttpOnly;" + secure + " SameSite=Strict; Path=/; Max-Age=0" });
  }

  if (url.pathname.startsWith("/api/")) {
    if (!requireAuth(req, res)) return;
    const store = readStore();

    if (req.method === "GET" && url.pathname === "/api/session") return json(res, 200, { authenticated: true });
    if (req.method === "GET" && url.pathname === "/api/dashboard") {
      return json(res, 200, {
        investigations: store.investigations,
        findings: store.findings,
        activities: store.activities,
        stats: {
          investigations: store.investigations.length,
          findings: store.findings.length,
          draftReports: store.findings.filter(x => x.status === "draft").length
        }
      });
    }
    if (req.method === "POST" && url.pathname === "/api/investigations") {
      try {
        const body = await readBody(req);
        const title = clean(body.title, 160);
        const target = clean(body.target, 300);
        if (!title || !target) return json(res, 400, { error: "Completá el nombre y el activo autorizado." });
        const item = { id: id(), title, target, program: clean(body.program, 160), scope: clean(body.scope, 2000), notes: clean(body.notes, 5000), authorization: body.authorization === true, createdAt: new Date().toISOString() };
        if (!item.authorization) return json(res, 400, { error: "Confirmá que tenés autorización y que el activo está dentro del alcance." });
        store.investigations.unshift(item);
        writeStore(store);
        return json(res, 201, { investigation: item });
      } catch (error) { return json(res, 400, { error: error.message }); }
    }
    if (req.method === "DELETE" && url.pathname.startsWith("/api/investigations/")) {
      const itemId = url.pathname.split("/").pop();
      store.investigations = store.investigations.filter(x => x.id !== itemId);
      store.findings = store.findings.filter(x => x.investigationId !== itemId);
      writeStore(store);
      return json(res, 200, { ok: true });
    }
    if (req.method === "POST" && url.pathname === "/api/activities") {
      try {
        const body = await readBody(req);
        const title = clean(body.title, 200);
        if (!title) return json(res, 400, { error: "Completá el trabajo realizado." });
        const status = ["pending", "submitted", "accepted"].includes(body.status) ? body.status : "pending";
        const rewardAmount = Math.max(0, Math.min(100000000, Number(body.rewardAmount) || 0));
        const paidAmount = Math.max(0, Math.min(100000000, Number(body.paidAmount) || 0));
        const item = { id: id(), title, program: clean(body.program, 160), status, rewardAmount, paidAmount, receivedDate: clean(body.receivedDate, 20), notes: clean(body.notes, 1000), createdAt: new Date().toISOString() };
        store.activities.unshift(item);
        writeStore(store);
        return json(res, 201, { activity: item });
      } catch (error) { return json(res, 400, { error: error.message }); }
    }
    if (req.method === "DELETE" && url.pathname.startsWith("/api/activities/")) {
      const itemId = url.pathname.split("/").pop();
      store.activities = store.activities.filter(x => x.id !== itemId);
      writeStore(store);
      return json(res, 200, { ok: true });
    }

    if (req.method === "POST" && url.pathname === "/api/findings") {
      try {
        const body = await readBody(req);
        const investigationId = clean(body.investigationId, 80);
        if (!store.investigations.some(x => x.id === investigationId)) return json(res, 400, { error: "Seleccioná una investigación existente." });
        const title = clean(body.title, 200);
        const description = clean(body.description, 5000);
        if (!title || !description) return json(res, 400, { error: "Completá el título y la descripción." });
        const finding = { id: id(), investigationId, title, description, severity: ["Informational", "Low", "Medium", "High", "Critical"].includes(body.severity) ? body.severity : "Informational", evidence: clean(body.evidence, 5000), remediation: clean(body.remediation, 3000), status: "draft", createdAt: new Date().toISOString() };
        store.findings.unshift(finding);
        writeStore(store);
        return json(res, 201, { finding });
      } catch (error) { return json(res, 400, { error: error.message }); }
    }
    if (req.method === "DELETE" && url.pathname.startsWith("/api/findings/")) {
      const itemId = url.pathname.split("/").pop();
      store.findings = store.findings.filter(x => x.id !== itemId);
      writeStore(store);
      return json(res, 200, { ok: true });
    }

    if (req.method === "GET" && url.pathname === "/api/hackerone/programs") {
      const username = process.env.HACKERONE_USERNAME || "";
      const token = process.env.HACKERONE_API_TOKEN || "";
      if (!username || !token) {
        return json(res, 503, { error: "La conexión con HackerOne todavía no está configurada. Agregá HACKERONE_USERNAME y HACKERONE_API_TOKEN como variables privadas del servicio." });
      }
      try {
        const page = Math.min(1000, Math.max(1, Number(url.searchParams.get("page") || 1)));
        const endpoint = new URL("https://api.hackerone.com/v1/hackers/programs");
        endpoint.searchParams.set("page[number]", String(page));
        endpoint.searchParams.set("page[size]", "100");
        const response = await fetch(endpoint, {
          headers: {
            "Authorization": "Basic " + Buffer.from(username + ":" + token).toString("base64"),
            "Accept": "application/json"
          },
          signal: AbortSignal.timeout(12000)
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          const message = response.status === 401 ? "HackerOne rechazó las credenciales. Revisá el usuario y token API." :
            response.status === 403 ? "La API devolvió acceso denegado. Tu cuenta o token puede no tener permiso para este recurso." :
            "HackerOne no pudo completar la consulta (HTTP " + response.status + ").";
          return json(res, 502, { error: message });
        }
        const programs = (Array.isArray(payload.data) ? payload.data : []).map(item => {
          const a = item.attributes || {};
          const handle = clean(a.handle, 120);
          return {
            id: String(item.id || ""),
            handle,
            name: clean(a.name || handle, 160),
            url: "https://hackerone.com/" + encodeURIComponent(handle),
            state: clean(a.state, 80),
            submissionState: clean(a.submission_state, 80),
            offersBounties: a.offers_bounties === true,
            openScope: a.open_scope === true,
            fastPayments: a.fast_payments === true,
            safeHarbor: a.gold_standard_safe_harbor === true
          };
        }).filter(item => item.handle);
        return json(res, 200, { programs, page, count: programs.length, source: "HackerOne Hacker API" });
      } catch (error) {
        return json(res, 502, { error: "No se pudo conectar con HackerOne. Intentá nuevamente más tarde." });
      }
    }



    if (req.method === "GET" && url.pathname === "/api/opportunity-reports") {
      return json(res, 200, { reports: store.opportunityReports });
    }
    if (req.method === "POST" && url.pathname === "/api/opportunity-reports/generate") {
      const username = process.env.HACKERONE_USERNAME || "";
      const token = process.env.HACKERONE_API_TOKEN || "";
      if (!username || !token) return json(res, 503, { error: "Primero hay que configurar la conexión con HackerOne." });
      try {
        const endpoint = new URL("https://api.hackerone.com/v1/hackers/programs");
        endpoint.searchParams.set("page[number]", "1");
        endpoint.searchParams.set("page[size]", "100");
        const response = await fetch(endpoint, {
          headers: { "Authorization": "Basic " + Buffer.from(username + ":" + token).toString("base64"), "Accept": "application/json" },
          signal: AbortSignal.timeout(15000)
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) return json(res, 502, { error: response.status === 401 ? "HackerOne rechazó las credenciales." : "HackerOne no pudo cargar programas (HTTP " + response.status + ")." });
        const candidates = (Array.isArray(payload.data) ? payload.data : []).map(item => {
          const a = item.attributes || {};
          const handle = clean(a.handle, 120);
          const name = clean(a.name || handle, 160);
          const score = (a.offers_bounties === true ? 3 : 0) + (a.gold_standard_safe_harbor === true ? 2 : 0) + (a.open_scope === true ? 1 : 0) + (a.fast_payments === true ? 1 : 0);
          return { handle, name, score, state: clean(a.submission_state || a.state, 80), offersBounties: a.offers_bounties === true, openScope: a.open_scope === true, safeHarbor: a.gold_standard_safe_harbor === true, fastPayments: a.fast_payments === true };
        }).filter(item => item.handle && item.offersBounties && (!item.state || /open|active/i.test(item.state)))
          .filter(item => !store.opportunityReports.some(report => report.program === "HackerOne — @" + item.handle && Date.now() - Date.parse(report.generatedAt || "") < 30 * 24 * 60 * 60 * 1000))
          .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, 3);
        if (!candidates.length) return json(res, 404, { error: "No se encontraron programas activos con recompensas en la primera página de tu cuenta." });
        const reports = candidates.map(item => ({
          id: id(),
          title: "Informe preliminar: " + item.name,
          company: item.name,
          program: "HackerOne — @" + item.handle,
          url: "https://hackerone.com/" + encodeURIComponent(item.handle),
          status: "Preliminar — validar política y scope",
          generatedAt: new Date().toISOString(),
          content: [
            "PROGRAMA: " + item.name + " (@" + item.handle + ")",
            "FUENTE: API oficial de HackerOne (datos de listado; no se descargó ni verificó la política completa).",
            "ESTADO INFORMADO POR API: " + (item.state || "No informado"),
            "SEÑALES: Recompensas: sí. Alcance abierto: " + (item.openScope ? "sí" : "no indicado") + ". Safe Harbor: " + (item.safeHarbor ? "indicado" : "no indicado") + ". Pagos rápidos: " + (item.fastPayments ? "indicados" : "no indicados") + ".",
            "",
            "ALCANCE Y REGLAS: Pendiente. Abrí el enlace oficial y comprobá manualmente activos in-scope, exclusiones, técnicas prohibidas, límites de automatización, requisitos de cuenta y elegibilidad territorial.",
            "",
            "PLAN DE REVISIÓN SEGURA: 1) Leer la política vigente y guardar su fecha. 2) Elegir únicamente un activo expresamente incluido. 3) Revisar código o configuraciones propias y documentación pública permitida. 4) Preparar pruebas manuales no destructivas sólo si la política las permite. 5) Registrar evidencia mínima, redactada y reproducible.",
            "",
            "NO REALIZADO: No se visitó el objetivo, no se escaneó, no se enviaron solicitudes de prueba y no se detectaron vulnerabilidades.",
            "",
            "PRÓXIMO PASO: Verificar el programa oficial antes de cualquier actividad. Este informe es una ficha de oportunidad, no un hallazgo ni una promesa de recompensa."
          ].join("\n")
        }));
        store.opportunityReports = reports.concat(store.opportunityReports).slice(0, 90);
        writeStore(store);
        return json(res, 201, { reports, count: reports.length, source: "HackerOne API" });
      } catch (error) {
        return json(res, 502, { error: "No se pudieron generar los informes. Intentá nuevamente." });
      }
    }

    if (req.method === "POST" && url.pathname === "/api/agent/research") {
      try {
        const body = await readBody(req);
        const company = clean(body.company, 160);
        const program = clean(body.program, 160);
        const assets = clean(body.assets, 3000);
        const policy = clean(body.policy, 12000);
        const material = clean(body.material, 12000);
        if (!company || !program || !assets || !policy) {
          return json(res, 400, { error: "Completá empresa, programa, activos autorizados y reglas oficiales." });
        }
        if (body.authorization !== true) {
          return json(res, 400, { error: "Confirmá que el programa permite esta investigación y que los activos están dentro del alcance." });
        }
        if (!process.env.GEMINI_API_KEY) {
          return json(res, 503, { error: "El motor IA no está habilitado: falta GEMINI_API_KEY. No se realizó ninguna investigación." });
        }
        const instructions = [
          "Sos SENTINEL AI, un analista de Bug Bounty responsable. Respondé en español.",
          "Analizá exclusivamente el texto de política, alcance y material que el usuario proporciona. No tenés navegador, no visites dominios, no envíes solicitudes HTTP, no escanees, no pruebes exploits y no interactúes con objetivos.",
          "Las reglas del programa son restricciones obligatorias. Extraé activos permitidos, exclusiones, límites de automatización, técnicas prohibidas, requisitos de cuenta y condiciones para reportar. Si la política prohíbe automatización, indicá BLOQUEADO para toda prueba automatizada.",
          "No inventes vulnerabilidades, evidencia, resultados, URLs ni permisos. Si faltan datos, declará qué falta. Diferenciá hipótesis de hallazgos demostrados.",
          "Priorizá la clasificación solicitada por el usuario con metas orientativas de búsqueda: 18 Critical (rojo), 12 High (naranja), 5 Medium (amarillo) y 9 Low (verde). Estas cifras NO son cuotas de hallazgos ni objetivos que debas completar: nunca inventes vulnerabilidades, no rebajes ni eleves severidades para alcanzar cantidades y acepta que puede haber cero hallazgos. La severidad debe basarse exclusivamente en impacto demostrado y en los criterios del programa; cuando no haya evidencia suficiente, marca HIPÓTESIS o NO CONFIRMADO.",
          "Producí un informe de investigación con: empresa y programa; resumen de alcance; restricciones y técnicas bloqueadas; oportunidades de revisión no intrusiva; análisis del material aportado; tabla de hallazgos confirmados e hipótesis separadas, ordenadas Critical, High, Medium y Low; para cada uno incluye evidencia disponible, confianza, impacto, evidencia faltante y motivo de la severidad; plan de validación manual segura; plantilla de reporte sólo si hay evidencia; recomendaciones. Incluí un resumen de conteo real por severidad y comparalo con las metas orientativas sin presentar metas como resultados.",
          "No sugieras acceder a cuentas ajenas, extraer datos, persistir, evadir controles, causar interrupciones, fuerza bruta, spam ni técnicas prohibidas por la política.",
          "No envíes reportes. Todo resultado es un borrador para revisión humana. No afirmes que investigaste el sitio real."
        ].join("\\n");
        const prompt = "EMPRESA: " + company + "\\nPROGRAMA: " + program + "\\nACTIVOS DECLARADOS EN SCOPE: " + assets + "\\nPOLÍTICA OFICIAL PEGADA POR EL USUARIO:\\n" + policy + "\\nMATERIAL PARA ANALIZAR (código, observaciones o evidencia redactada):\\n" + (material || "No proporcionado.");
        let report;
        try {
          report = await callGemini(instructions, prompt, 3000);
        } catch (error) {
          return json(res, 502, { error: error.message || "Gemini no pudo completar el análisis." });
        }
        if (!report) return json(res, 502, { error: "La IA no devolvió un informe." });
        return json(res, 200, { report, status: "draft", disclaimer: "Análisis documental del material aportado; no se visitó ni probó el objetivo." });
      } catch (error) {
        return json(res, 502, { error: "No se pudo completar la investigación asistida por IA." });
      }
    }

    if (req.method === "POST" && url.pathname === "/api/assistant") {
      try {
        const body = await readBody(req);
        const question = clean(body.question, 5000);
        if (!question) return json(res, 400, { error: "Escribí una consulta." });
        if (!process.env.GEMINI_API_KEY) return json(res, 200, { answer: "El asistente IA todavía no está conectado. Falta configurar GEMINI_API_KEY en el archivo privado .env; nunca la publiques en GitHub." });
        const answer = await callGemini([
          "Sos el asistente técnico de SENTINEL AI y respondés siempre en español claro, con pasos simples y ordenados.",
          "Tu ámbito es la ciberseguridad defensiva, aprendizaje, laboratorios propios y Bug Bounty dentro del alcance expresamente autorizado.",
          "Ayudá a interpretar políticas y scopes, explicar vulnerabilidades, revisar fragmentos de código aportados por el usuario, proponer verificaciones no destructivas, evaluar impacto con prudencia y redactar informes responsables.",
          "Antes de recomendar una prueba sobre un sistema real, pedí confirmar que el activo está dentro del scope y que la técnica está permitida por las reglas del programa. Si no hay autorización clara, limitate a explicar el concepto o proponer un laboratorio local.",
          "Priorizá análisis pasivo, revisión estática y pruebas manuales seguras. No ejecutes acciones: no tenés acceso a los sistemas del usuario ni podés afirmar que escaneaste, probaste o verificaste un objetivo.",
          "No ayudes con robo de credenciales o datos, malware, persistencia, evasión, acceso no autorizado, interrupción de servicios, exfiltración ni explotación destructiva. Ofrecé alternativas defensivas y seguras.",
          "Nunca inventes programas, reglas, evidencias, resultados ni vulnerabilidades. Diferenciá claramente hipótesis, indicios y hallazgos confirmados. No declares una vulnerabilidad confirmada sin evidencia reproducible.",
          "Al analizar código, explicá el fragmento relevante, el posible problema, su impacto, cómo validarlo de forma segura y cómo corregirlo. Advertí si falta contexto.",
          "Al redactar informes, incluí título, resumen, activo afectado, precondiciones, pasos de reproducción seguros, impacto demostrado, evidencia redactada y recomendación. Marcá como borrador todo lo que requiera validación.",
          "No solicites ni repitas contraseñas, tokens, claves API, códigos de autenticación ni datos personales. Recordá que el usuario debe revisar y aprobar cada prueba e informe."
        ].join("\\n"), question, 1200);
        return json(res, 200, { answer });
      } catch (error) { return json(res, 502, { error: "Error al conectar con el asistente IA." }); }
    }
    return json(res, 404, { error: "Ruta API no encontrada." });
  }

  if (req.method !== "GET" && req.method !== "HEAD") return json(res, 405, { error: "Método no permitido." });
  const requested = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname).replace(/^\/+/, "");
  const file = path.resolve(PUBLIC_DIR, requested);
  if (!file.startsWith(PUBLIC_DIR + path.sep) && file !== path.join(PUBLIC_DIR, "index.html")) return json(res, 403, { error: "Acceso denegado." });
  fs.readFile(file, (error, data) => {
    if (error) return json(res, 404, { error: "No encontrado." });
    res.writeHead(200, { "Content-Type": contentType(file), "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'" });
    res.end(req.method === "HEAD" ? undefined : data);
  });
});

server.listen(PORT, () => console.log(`SENTINEL AI activo en el puerto ${PORT}`));