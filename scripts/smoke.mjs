// Smoke del build: arranca `next start` en el puerto 3100 y compara el status HTTP de cada ruta.
// Uso: node scripts/smoke.mjs <ruta=status> [<ruta=status> ...]   (ej. /api/health=200 /=307)
// Salida: 0 = todos los status coinciden · 1 = algún status difiere o el servidor no respondió ·
//         2 = uso incorrecto, falta el build (.next/BUILD_ID) o el puerto 3100 está ocupado.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const PORT = 3100;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const READY_TIMEOUT_MS = 60_000;

function usage(message) {
  console.error(message);
  console.error("Uso: node scripts/smoke.mjs <ruta=status> [<ruta=status> ...]");
  process.exit(2);
}

const checks = process.argv.slice(2).map((arg) => {
  const match = /^(\/[^=\s]*)=(\d{3})$/.exec(arg);
  if (!match) usage(`Argumento inválido: ${arg}`);
  return { path: match[1], expected: Number(match[2]) };
});
if (checks.length === 0) usage("Falta al menos un argumento ruta=status.");

if (!existsSync(resolve(".next/BUILD_ID"))) {
  console.error("No hay build: ejecute `pnpm build` antes de `pnpm smoke`.");
  process.exit(2);
}

async function statusOf(path) {
  const response = await fetch(`${BASE_URL}${path}`, { redirect: "manual" });
  await response.body?.cancel();
  return response.status;
}

async function portInUse() {
  try {
    await statusOf("/api/health");
    return true;
  } catch {
    return false;
  }
}

if (await portInUse()) {
  console.error(`El puerto ${PORT} ya está en uso. Detenga ese proceso y vuelva a intentar.`);
  process.exit(2);
}

if (existsSync(resolve(".env.local"))) process.loadEnvFile(".env.local");

const nextBin = resolve("node_modules/next/dist/bin/next");
const server = spawn(process.execPath, [nextBin, "start", "--port", String(PORT)], {
  env: process.env,
  stdio: ["ignore", "ignore", "inherit"],
});

let exitCode = 1;
try {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  let ready = false;
  while (Date.now() < deadline) {
    try {
      if ((await statusOf("/api/health")) === 200) {
        ready = true;
        break;
      }
    } catch {
      // el servidor todavía no acepta conexiones
    }
    await sleep(500);
  }

  if (!ready) {
    console.error(`/api/health no respondió 200 en ${READY_TIMEOUT_MS / 1000} s.`);
  } else {
    let mismatches = 0;
    for (const { path, expected } of checks) {
      const actual = await statusOf(path);
      const ok = actual === expected;
      if (!ok) mismatches += 1;
      console.log(`${ok ? "OK  " : "FALLA"} ${path} → ${actual} (esperado ${expected})`);
    }
    exitCode = mismatches === 0 ? 0 : 1;
  }
} finally {
  server.kill("SIGTERM");
}

process.exit(exitCode);
