const { spawn } = require("node:child_process");
const { createServer } = require("node:net");
const { once } = require("node:events");
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const os = require("node:os");
const path = require("node:path");

let child;
let baseUrl;

before(async () => {
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address();
  await new Promise(resolve => probe.close(resolve));
  baseUrl = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, ["server.js"], {
    cwd: path.join(__dirname, ".."),
    env: {
      ...process.env,
      PORT: String(port),
      DATA_DIR: path.join(os.tmpdir(), `sentinel-test-${process.pid}`),
      ADMIN_PASSWORD: "test-password-long-enough",
      SESSION_SECRET: "test-session-secret-long-enough-for-tests"
    },
    stdio: "ignore"
  });

  let ready = false;
  for (let i = 0; i < 40; i += 1) {
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) { ready = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(ready, true, "El servidor debe iniciar para ejecutar las pruebas.");
});

after(() => {
  if (child && !child.killed) child.kill("SIGTERM");
});

test("el endpoint de salud responde correctamente", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.ok, true);
  assert.equal(data.app, "SENTINEL AI");
});

test("el panel web carga la página principal", async () => {
  const response = await fetch(baseUrl);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/html/);
  assert.match(await response.text(), /SENTINEL AI/);
});

test("los datos privados requieren una sesión", async () => {
  const response = await fetch(`${baseUrl}/api/dashboard`);
  assert.equal(response.status, 401);
});


test("rechaza solicitudes de escritura desde otro origen", async () => {
  const response = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://sitio-ajeno.example" },
    body: JSON.stringify({ password: "test-password-long-enough" })
  });
  assert.equal(response.status, 403);
});

test("permite iniciar sesión y consultar el panel con la cookie", async () => {
  const login = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "test-password-long-enough" })
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  assert.doesNotMatch(cookie, / Secure;/);
  const dashboard = await fetch(`${baseUrl}/api/dashboard`, { headers: { Cookie: cookie.split(";")[0] } });
  assert.equal(dashboard.status, 200);
  const data = await dashboard.json();
  assert.ok(Array.isArray(data.investigations));
  assert.ok(Array.isArray(data.findings));
});

test("el servidor no inicia si falta una contraseña administrativa fuerte", () => {
  const { spawnSync } = require("node:child_process");
  const env = { ...process.env, PORT: "0", SESSION_SECRET: "test-session-secret-long-enough-for-tests", DATA_DIR: path.join(os.tmpdir(), `sentinel-no-password-${process.pid}`) };
  delete env.ADMIN_PASSWORD;
  const result = spawnSync(process.execPath, ["server.js"], { cwd: path.join(__dirname, ".."), env, encoding: "utf8" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /ADMIN_PASSWORD/);
});

test("el servidor no inicia si falta un secreto de sesión fuerte", () => {
  const { spawnSync } = require("node:child_process");
  const env = { ...process.env, PORT: "0", ADMIN_PASSWORD: "test-password-long-enough", DATA_DIR: path.join(os.tmpdir(), `sentinel-no-secret-${process.pid}`) };
  delete env.SESSION_SECRET;
  const result = spawnSync(process.execPath, ["server.js"], { cwd: path.join(__dirname, ".."), env, encoding: "utf8" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /SESSION_SECRET/);
});

test("la integración HackerOne no expone datos si faltan credenciales", async () => {
  const login = await fetch(baseUrl + "/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "test-password-long-enough" })
  });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const response = await fetch(baseUrl + "/api/hackerone/programs", { headers: { Cookie: cookie } });
  assert.equal(response.status, 503);
  const data = await response.json();
  assert.match(data.error, /HackerOne/);
});

test("cerrar sesión invalida la cookie y permite volver a ingresar", async () => {
  const login = await fetch(baseUrl + "/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "test-password-long-enough" })
  });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const logout = await fetch(baseUrl + "/api/logout", {
    method: "POST",
    headers: { Cookie: cookie, "Content-Type": "application/json" },
    body: "{}"
  });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get("set-cookie"), /Max-Age=0/);
  const dashboard = await fetch(baseUrl + "/api/dashboard", { headers: { Cookie: cookie } });
  assert.equal(dashboard.status, 401);
});
