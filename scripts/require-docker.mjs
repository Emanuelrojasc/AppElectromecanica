// Comprueba que Docker esté disponible antes de cualquier comando de base de datos.
// Uso:
//   node scripts/require-docker.mjs                   → solo verifica Docker (exit 0 / 1)
//   node scripts/require-docker.mjs --ensure-running  → además arranca Supabase local si no corre,
//                                                       lo reinicia si supabase/config.jsonc cambió
//                                                       y escribe .env.local
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const DOCKER_MESSAGE =
  "Docker no está disponible. Instale y abra Docker Desktop (https://www.docker.com/products/docker-desktop/) u OrbStack (https://orbstack.dev) y vuelva a intentar.";
const CONFIG_PATH = resolve("supabase/config.jsonc");
const MARKER_PATH = resolve("supabase/.temp/mmi-config-applied");

function supabaseBin() {
  const local = resolve("node_modules/.bin/supabase");
  return existsSync(local) ? local : "supabase";
}

function run(command, args, inherit) {
  const result = spawnSync(command, args, { stdio: inherit ? "inherit" : "ignore" });
  return result.status === 0;
}

function markConfigApplied() {
  mkdirSync(dirname(MARKER_PATH), { recursive: true });
  writeFileSync(MARKER_PATH, `${new Date().toISOString()}\n`);
}

function configChangedSinceStart() {
  if (!existsSync(CONFIG_PATH)) return false;
  if (!existsSync(MARKER_PATH)) return true;
  return statSync(CONFIG_PATH).mtimeMs > statSync(MARKER_PATH).mtimeMs;
}

if (!run("docker", ["info"], false)) {
  console.error(DOCKER_MESSAGE);
  process.exit(1);
}

if (process.argv.includes("--ensure-running")) {
  const bin = supabaseBin();
  const running = run(bin, ["status"], false);

  if (running && configChangedSinceStart()) {
    console.log(
      "supabase/config.jsonc cambió desde el último arranque: reiniciando Supabase local.",
    );
    if (!run(bin, ["stop"], true)) process.exit(1);
    if (!run(bin, ["start"], true)) process.exit(1);
    markConfigApplied();
  } else if (!running) {
    if (!run(bin, ["start"], true)) {
      console.error(
        "No se pudo arrancar Supabase local (supabase start). Revise la salida anterior.",
      );
      process.exit(1);
    }
    markConfigApplied();
  }

  if (!run(process.execPath, [resolve("scripts/write-env-local.mjs")], true)) process.exit(1);
}

process.exit(0);
