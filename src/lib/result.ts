// Envoltorio único de respuesta para server actions y route handlers, y la única traducción
// SQLSTATE → código de error (§5 de blueprint.md). Nunca se muestra el mensaje técnico al usuario.

export type ErrorCode =
  | "VALIDATION_FAILED"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INVALID_TRANSITION"
  | "PRECONDITION_FAILED"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INTERNAL";

export type ResultError = {
  code: ErrorCode;
  message: string;
  /** Solo con VALIDATION_FAILED: errores por campo. */
  fields?: Record<string, string>;
};

export type Result<T> = { ok: true; data: T } | { ok: false; error: ResultError };

const HTTP_STATUS: Record<ErrorCode, number> = {
  VALIDATION_FAILED: 422,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  INVALID_TRANSITION: 409,
  PRECONDITION_FAILED: 409,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

/** Mensajes por defecto, iguales a `errors.*` de messages/catalog.json (es). */
const DEFAULT_MESSAGE: Record<ErrorCode, string> = {
  VALIDATION_FAILED: "Revise los campos marcados.",
  UNAUTHENTICATED: "Su sesión terminó. Ingrese de nuevo.",
  FORBIDDEN: "No tiene permiso para hacer esto.",
  NOT_FOUND: "No encontramos lo que busca.",
  INVALID_TRANSITION: "La orden no puede pasar a ese estado.",
  PRECONDITION_FAILED: "Falta completar un requisito antes de continuar.",
  CONFLICT: "Otra persona cambió estos datos. Recargue e intente de nuevo.",
  RATE_LIMITED: "Demasiados intentos. Espere un momento e intente de nuevo.",
  INTERNAL: "Ocurrió un error inesperado. Intente de nuevo.",
};

const SQLSTATE_TO_CODE: Record<string, ErrorCode> = {
  MM001: "INVALID_TRANSITION",
  MM002: "PRECONDITION_FAILED",
  MM004: "PRECONDITION_FAILED",
  MM005: "PRECONDITION_FAILED",
  MM009: "PRECONDITION_FAILED",
  "23505": "CONFLICT",
  MM003: "CONFLICT",
  MM006: "CONFLICT",
  MM010: "CONFLICT",
  MM011: "CONFLICT",
  "42501": "FORBIDDEN",
  MM012: "FORBIDDEN",
  MM008: "RATE_LIMITED",
};

export function ok<T>(data: T): Result<T>;
export function ok(): Result<void>;
export function ok<T>(data?: T): Result<T | undefined> {
  return { ok: true, data };
}

export function fail<T = never>(
  code: ErrorCode,
  message?: string,
  fields?: Record<string, string>,
): Result<T> {
  const error: ResultError = { code, message: message ?? DEFAULT_MESSAGE[code] };
  if (fields) error.fields = fields;
  return { ok: false, error };
}

export function httpStatus(code: ErrorCode): number {
  return HTTP_STATUS[code];
}

/** Traduce un error de Postgres/PostgREST (`{ code: SQLSTATE }`) a un Result fallido. */
export function toResultError<T = never>(err: { code?: string; message?: string }): Result<T> {
  const code = (err.code && SQLSTATE_TO_CODE[err.code]) || "INTERNAL";
  return fail<T>(code);
}
