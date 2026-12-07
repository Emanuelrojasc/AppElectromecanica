// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { log, requestId } from "@/lib/log";

let out: MockInstance<typeof console.log>;
let err: MockInstance<typeof console.error>;

beforeEach(() => {
  out = vi.spyOn(console, "log").mockImplementation(() => {});
  err = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

/** Única línea escrita en el espía, ya parseada. */
function onlyLine(spy: MockInstance<typeof console.log>): Record<string, unknown> {
  expect(spy).toHaveBeenCalledTimes(1);
  const [line] = spy.mock.calls[0] ?? [];
  expect(typeof line).toBe("string");
  expect(String(line)).not.toContain("\n");
  return JSON.parse(String(line));
}

describe("log", () => {
  it("escribe una línea JSON válida con ts, level, event y los campos", () => {
    log("info", "order.created", { orderId: "o-1", count: 2 });
    const entry = onlyLine(out);
    expect(entry).toMatchObject({
      level: "info",
      event: "order.created",
      orderId: "o-1",
      count: 2,
    });
    expect(Number.isNaN(Date.parse(String(entry.ts)))).toBe(false);
  });

  it("redacta password y una clave anidada como apiKey", () => {
    log("info", "x", { password: "p", nested: { apiKey: "k" } });
    const entry = onlyLine(out);
    expect(entry.password).toBe("[REDACTED]");
    expect(entry.nested).toEqual({ apiKey: "[REDACTED]" });
    expect(JSON.stringify(entry)).not.toMatch(/"p"|"k"/);
  });

  it.each(["token", "client_secret", "Authorization", "cookie", "SERVICE_ROLE_KEY"])(
    "redacta la clave %s también dentro de listas",
    (key) => {
      log("info", "x", { list: [{ [key]: "valor-secreto" }] });
      expect(JSON.stringify(onlyLine(out))).not.toContain("valor-secreto");
    },
  );

  it("con LOG_LEVEL=warn un info no escribe nada y un warn sí", () => {
    vi.stubEnv("LOG_LEVEL", "warn");
    log("info", "ignored");
    expect(out).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
    log("warn", "kept");
    expect(onlyLine(err)).toMatchObject({ level: "warn", event: "kept" });
  });

  it("los errores van a console.error y un Error se serializa sin stack", () => {
    log("error", "request.error", { cause: new Error("falló") });
    const entry = onlyLine(err);
    expect(entry.cause).toEqual({ name: "Error", message: "falló" });
    expect(out).not.toHaveBeenCalled();
  });

  it("un campo no puede sobrescribir level ni event", () => {
    log("info", "real", { level: "error", event: "falso" });
    expect(onlyLine(out)).toMatchObject({ level: "info", event: "real" });
  });

  it("un LOG_LEVEL inválido no lanza y usa info", () => {
    vi.stubEnv("LOG_LEVEL", "verbose");
    expect(() => log("info", "x")).not.toThrow();
    expect(out).toHaveBeenCalledTimes(1);
  });

  it("una referencia circular no rompe la serialización", () => {
    const loop: Record<string, unknown> = { name: "a" };
    loop.self = loop;
    log("info", "x", { loop });
    expect(onlyLine(out).loop).toEqual({ name: "a", self: "[Circular]" });
  });
});

describe("requestId", () => {
  it("devuelve un UUID distinto en cada llamada", () => {
    const a = requestId();
    expect(a).toMatch(/^[0-9a-f-]{36}$/);
    expect(requestId()).not.toBe(a);
  });
});
