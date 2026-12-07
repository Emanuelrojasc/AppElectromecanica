// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const deliverPendingNotifications = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({ rpc }),
}));

vi.mock("@/lib/email/send", () => ({ deliverPendingNotifications }));

const { GET } = await import("@/app/api/cron/daily/route");

const SECRET = "x".repeat(32);

function request(authorization?: string): Request {
  const headers = new Headers();
  if (authorization !== undefined) headers.set("authorization", authorization);
  return new Request("http://localhost/api/cron/daily", { headers });
}

describe("GET /api/cron/daily", () => {
  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", SECRET);
    rpc.mockReset();
    rpc.mockImplementation(async (fn: string) => ({
      data: fn === "compute_preventive_suggestions" ? 3 : 4,
      error: null,
    }));
    deliverPendingNotifications.mockReset();
    deliverPendingNotifications.mockResolvedValue(2);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("responde 401 sin cabecera Authorization y no llama rpc", async () => {
    const res = await GET(request());
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ ok: false, error: { code: "UNAUTHENTICATED" } });
    expect(rpc).not.toHaveBeenCalled();
    expect(deliverPendingNotifications).not.toHaveBeenCalled();
  });

  it("responde 401 con un secreto incorrecto de la misma longitud y no llama rpc", async () => {
    const res = await GET(request(`Bearer ${"y".repeat(32)}`));
    expect(res.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("responde 401 con un secreto de otra longitud y no llama rpc", async () => {
    const res = await GET(request("Bearer corto"));
    expect(res.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("con el secreto correcto llama ambas funciones con la fecha de Costa Rica y devuelve sus resultados", async () => {
    // 2026-03-01 03:00 UTC = 2026-02-28 21:00 en Costa Rica (UTC-6).
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-03-01T03:00:00Z"));

    const res = await GET(request(`Bearer ${SECRET}`));
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("compute_preventive_suggestions", { p_today: "2026-02-28" });
    expect(rpc).toHaveBeenCalledWith("expire_quotes", { p_today: "2026-02-28" });
    expect(deliverPendingNotifications).toHaveBeenCalledTimes(1);
    expect(await res.json()).toEqual({
      ok: true,
      data: { suggestions: 3, expiredQuotes: 4, emailsSent: 2 },
    });
  });

  it("si expire_quotes falla responde con el error tipado y no envía correos", async () => {
    rpc.mockImplementation(async (fn: string) =>
      fn === "expire_quotes"
        ? { data: null, error: { code: "42501", message: "permission denied" } }
        : { data: 3, error: null },
    );

    const res = await GET(request(`Bearer ${SECRET}`));
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ ok: false });
    expect(deliverPendingNotifications).not.toHaveBeenCalled();
  });
});
