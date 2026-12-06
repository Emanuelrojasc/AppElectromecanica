// Escribe .env.local a partir de `supabase status -o json` (Supabase local debe estar corriendo).
// Conserva cualquier otra clave que ya exista en .env.local (por ejemplo LOG_LEVEL o RESEND_API_KEY).
// Uso: pnpm db:env  (también lo llama scripts/require-docker.mjs --ensure-running)
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const ENV_PATH = resolve(".env.local");

function supabaseBin() {
  const local = resolve("node_modules/.bin/supabase");
  return existsSync(local) ? local : "supabase";
}

const status = spawnSync(supabaseBin(), ["status", "-o", "json"], { encoding: "utf8" });
if (status.status !== 0) {
  console.error("`supabase status -o json` falló. Arranque Supabase local con `pnpm db:start`.");
  process.exit(1);
}

let info;
try {
  const text = status.stdout.slice(status.stdout.indexOf("{"));
  info = JSON.parse(text);
} catch {
  console.error("No se pudo leer la salida JSON de `supabase status -o json`.");
  process.exit(1);
}

const apiUrl = info.API_URL;
const anonKey = info.ANON_KEY ?? info.PUBLISHABLE_KEY;
const serviceRoleKey = info.SERVICE_ROLE_KEY ?? info.SECRET_KEY;
if (!apiUrl || !anonKey || !serviceRoleKey) {
  console.error(
    "La salida de `supabase status -o json` no trae API_URL, ANON_KEY o SERVICE_ROLE_KEY.",
  );
  process.exit(1);
}

const managed = {
  NEXT_PUBLIC_SUPABASE_URL: apiUrl,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey,
  SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey,
  NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3000",
  EMAIL_TRANSPORT: "log",
  RESEND_DEFAULT_FROM: "My Maintenance Intelligence <no-responder@mmi.test>",
  CRON_SECRET: "local-cron-secret-change-me",
};

const preserved = [];
if (existsSync(ENV_PATH)) {
  for (const line of readFileSync(ENV_PATH, "utf8").split("\n")) {
    const key = line.split("=")[0]?.trim();
    if (line.trim() === "" || line.trim().startsWith("#")) continue;
    if (key && !(key in managed)) preserved.push(line);
  }
}

const lines = [
  "# Generado por scripts/write-env-local.mjs desde `supabase status -o json`. No se compromete.",
  ...Object.entries(managed).map(([key, value]) => `${key}="${value}"`),
  ...preserved,
  "",
];
writeFileSync(ENV_PATH, lines.join("\n"));
console.log(".env.local actualizado.");
