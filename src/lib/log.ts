// Logging estructurado (paso 69): una línea JSON por evento, apta para los logs de Vercel. Solo usa APIs globales
// (console, crypto, Date) para funcionar también en el runtime edge, donde corre onRequestError.
import { logEnv } from "@/lib/env";

export type LogLevel = "debug" | "info" | "warn" | "error";

const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const SENSITIVE_KEY = /password|token|secret|key|authorization|cookie/i;
const REDACTED = "[REDACTED]";
const RESERVED = new Set(["ts", "level", "event"]);

/** Nivel mínimo configurado; un LOG_LEVEL inválido no debe romper la solicitud que se está registrando. */
function minimumLevel(): LogLevel {
  try {
    return logEnv().LOG_LEVEL;
  } catch {
    return "info";
  }
}

/** Copia redactada: toda clave sensible, a cualquier profundidad, vale "[REDACTED]". */
function redact(value: unknown, seen: WeakSet<object>): unknown {
  if (value instanceof Error) return { name: value.name, message: value.message };
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "bigint") return value.toString();
  if (value === null || typeof value !== "object") return value;
  if (seen.has(value)) return "[Circular]";
  seen.add(value);
  if (Array.isArray(value)) return value.map((item) => redact(item, seen));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SENSITIVE_KEY.test(key) ? REDACTED : redact(item, seen),
    ]),
  );
}

/**
 * Escribe `{ ts, level, event, ...fields }` como una sola línea JSON: debug e info a console.log, warn y error a
 * console.error. No escribe nada por debajo de LOG_LEVEL. Los campos ts, level y event no se pueden sobrescribir.
 */
export function log(level: LogLevel, event: string, fields: Record<string, unknown> = {}): void {
  if (ORDER[level] < ORDER[minimumLevel()]) return;
  const safe = redact(fields, new WeakSet()) as Record<string, unknown>;
  const rest = Object.fromEntries(Object.entries(safe).filter(([key]) => !RESERVED.has(key)));
  const line = JSON.stringify({ ts: new Date().toISOString(), level, event, ...rest });
  if (level === "warn" || level === "error") console.error(line);
  else console.log(line);
}

/** Identificador para correlacionar las líneas de una misma solicitud. */
export function requestId(): string {
  return crypto.randomUUID();
}
