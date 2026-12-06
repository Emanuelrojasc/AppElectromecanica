// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cronEnv,
  EnvError,
  emailEnv,
  isProduction,
  logEnv,
  publicSupabaseEnv,
  readSupabasePublicEnv,
} from "@/lib/env";
import { fail, httpStatus, ok, toResultError } from "@/lib/result";

afterEach(() => {
  vi.unstubAllEnvs();
});

function captureError(fn: () => unknown): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("publicSupabaseEnv / readSupabasePublicEnv", () => {
  it("devuelve la URL y la llave cuando existen", () => {
    expect(publicSupabaseEnv().NEXT_PUBLIC_SUPABASE_URL).toBe(process.env.NEXT_PUBLIC_SUPABASE_URL);
    expect(readSupabasePublicEnv()).toBeDefined();
  });

  it("lanza EnvError con el nombre de la variable cuando falta la URL", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);
    const error = captureError(() => publicSupabaseEnv());
    expect(error).toBeInstanceOf(EnvError);
    expect((error as EnvError).message).toContain("NEXT_PUBLIC_SUPABASE_URL");
    expect((error as EnvError).variables).toContain("NEXT_PUBLIC_SUPABASE_URL");
  });

  it("readSupabasePublicEnv devuelve undefined cuando falta la URL", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);
    expect(readSupabasePublicEnv()).toBeUndefined();
  });

  it("una cadena vacía cuenta como ausente", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    expect(() => publicSupabaseEnv()).toThrow("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  });
});

describe("emailEnv", () => {
  it("con resend y sin RESEND_API_KEY lanza EnvError que la nombra", () => {
    vi.stubEnv("EMAIL_TRANSPORT", "resend");
    vi.stubEnv("RESEND_API_KEY", undefined);
    const error = captureError(() => emailEnv());
    expect(error).toBeInstanceOf(EnvError);
    expect((error as EnvError).message).toContain("RESEND_API_KEY");
  });

  it("con log no exige RESEND_API_KEY", () => {
    vi.stubEnv("EMAIL_TRANSPORT", "log");
    vi.stubEnv("RESEND_API_KEY", undefined);
    expect(emailEnv().EMAIL_TRANSPORT).toBe("log");
  });

  it("usa log por defecto", () => {
    vi.stubEnv("EMAIL_TRANSPORT", undefined);
    expect(emailEnv().EMAIL_TRANSPORT).toBe("log");
  });
});

describe("cronEnv, logEnv, isProduction", () => {
  it("CRON_SECRET exige al menos 16 caracteres", () => {
    vi.stubEnv("CRON_SECRET", "corto");
    expect(() => cronEnv()).toThrow(EnvError);
  });

  it("LOG_LEVEL vale info por defecto", () => {
    vi.stubEnv("LOG_LEVEL", undefined);
    expect(logEnv().LOG_LEVEL).toBe("info");
  });

  it("isProduction solo es true con VERCEL_ENV=production", () => {
    vi.stubEnv("VERCEL_ENV", undefined);
    expect(isProduction()).toBe(false);
    vi.stubEnv("VERCEL_ENV", "production");
    expect(isProduction()).toBe(true);
  });
});

describe("toResultError", () => {
  it.each([
    ["MM001", "INVALID_TRANSITION", 409],
    ["42501", "FORBIDDEN", 403],
    ["23505", "CONFLICT", 409],
    ["XX999", "INTERNAL", 500],
  ] as const)("SQLSTATE %s → %s (%i)", (sqlstate, code, status) => {
    const result = toResultError({ code: sqlstate, message: "detalle técnico" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe(code);
    expect(httpStatus(result.error.code)).toBe(status);
    expect(result.error.message).not.toContain("detalle técnico");
  });

  it("sin código devuelve INTERNAL", () => {
    const result = toResultError({});
    expect(result.ok ? null : result.error.code).toBe("INTERNAL");
  });
});

describe("ok / fail", () => {
  it("ok envuelve los datos", () => {
    expect(ok({ id: 1 })).toEqual({ ok: true, data: { id: 1 } });
  });

  it("fail incluye fields solo cuando se pasan", () => {
    expect(fail("VALIDATION_FAILED", "Revise", { email: "Requerido" })).toEqual({
      ok: false,
      error: { code: "VALIDATION_FAILED", message: "Revise", fields: { email: "Requerido" } },
    });
    expect(fail("NOT_FOUND")).toEqual({
      ok: false,
      error: { code: "NOT_FOUND", message: "No encontramos lo que busca." },
    });
  });
});
