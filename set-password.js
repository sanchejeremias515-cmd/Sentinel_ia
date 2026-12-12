const fs = require("node:fs");
const path = require("node:path");

const root = __dirname;
const envPath = path.join(root, ".env");
const passwordPath = path.join(root, ".admin-password");

function readPassword(label) {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    if (!input.isTTY || typeof input.setRawMode !== "function") {
      reject(new Error("Abrí Termux directamente para ejecutar este comando."));
      return;
    }

    let value = "";
    process.stdout.write(label);
    input.setRawMode(true);
    input.resume();
    const onData = (chunk) => {
      for (const char of chunk.toString("utf8")) {
        if (char === "\u0003") {
          cleanup();
          process.stdout.write("\nCancelado.\n");
          reject(new Error("Cancelado."));
          return;
        }
        if (char === "\r" || char === "\n") {
          cleanup();
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        if (char === "\u007f" || char === "\b") {
          if (value.length) {
            value = value.slice(0, -1);
            process.stdout.write("\b \b");
          }
          continue;
        }
        if (char >= " " && char <= "~") {
          value += char;
          process.stdout.write("*");
        }
      }
    };
    function cleanup() {
      input.removeListener("data", onData);
      input.setRawMode(false);
      input.pause();
    }
    input.on("data", onData);
  });
}

async function main() {
  const first = await readPassword("Nueva contraseña (mínimo 12 caracteres): ");
  if (first.length < 12) throw new Error("La contraseña debe tener al menos 12 caracteres.");
  const second = await readPassword("Repetí la contraseña: ");
  if (first !== second) throw new Error("Las contraseñas no coinciden.");

  let env = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
  const line = "ADMIN_PASSWORD=" + first;
  if (/^ADMIN_PASSWORD=.*$/m.test(env)) {
    env = env.replace(/^ADMIN_PASSWORD=.*$/m, line);
  } else {
    env += (env && !env.endsWith("\n") ? "\n" : "") + line + "\n";
  }
  fs.writeFileSync(envPath, env, { mode: 0o600 });
  fs.chmodSync(envPath, 0o600);
  fs.writeFileSync(passwordPath, first + "\n", { mode: 0o600 });
  fs.chmodSync(passwordPath, 0o600);
  console.log("Contraseña actualizada en .env y guardada en .admin-password.");
  console.log("Reiniciá Sentinel para que tome el cambio. No compartas esos archivos.");
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
