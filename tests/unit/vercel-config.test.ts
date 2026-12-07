// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

const root = process.cwd();

type Cron = { path: string; schedule: string };

describe("vercel.json", () => {
  const vercel = JSON.parse(readFileSync(resolve(root, "vercel.json"), "utf8")) as {
    crons?: Cron[];
  };

  it("programa el cron /api/cron/daily a las 12:00 UTC (06:00 en Costa Rica)", () => {
    expect(vercel.crons).toContainEqual({ path: "/api/cron/daily", schedule: "0 12 * * *" });
  });

  it("cada cron apunta a un route handler que existe", () => {
    expect(existsSync(resolve(root, "src/app/api/cron/daily/route.ts"))).toBe(true);
    for (const cron of vercel.crons ?? []) {
      expect(existsSync(resolve(root, `src/app${cron.path}/route.ts`))).toBe(true);
    }
  });
});

describe("next.config.ts", () => {
  it("mantiene cacheComponents en false y sin X-Powered-By", () => {
    expect(nextConfig.cacheComponents).toBe(false);
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it("headers() aplica las cinco cabeceras de seguridad a toda ruta", async () => {
    expect(nextConfig.headers).toBeTypeOf("function");
    const rules = (await nextConfig.headers?.()) ?? [];
    const all = rules.find((rule) => rule.source === "/(.*)");
    expect(all).toBeDefined();
    const headers = Object.fromEntries((all?.headers ?? []).map((h) => [h.key, h.value]));
    expect(headers).toEqual({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Frame-Options": "DENY",
      "Permissions-Policy": "camera=(self), geolocation=(self), microphone=()",
      "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
    });
  });

  it("incluye las fuentes en las funciones que generan PDF", () => {
    expect(nextConfig.outputFileTracingIncludes).toMatchObject({
      "/api/v1/orders/[id]/report": ["./src/app/fonts/**"],
      "/api/v1/quotes/[id]/pdf": ["./src/app/fonts/**"],
    });
  });
});
