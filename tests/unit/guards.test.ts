// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { decideAccess } from "@/lib/auth/guards";
import { isPublicPath, proxy } from "@/proxy";

afterEach(() => {
  vi.unstubAllEnvs();
});

function ctx(userType: "internal" | "client", permissions: string[] = []) {
  const set = new Set(permissions);
  return { profile: { user_type: userType }, can: (code: string) => set.has(code) };
}

describe("decideAccess", () => {
  it("sin usuario → /login", () => {
    expect(decideAccess(null, { area: "internal" })).toEqual({ redirect: "/login" });
    expect(decideAccess(null, { area: "client" })).toEqual({ redirect: "/login" });
  });

  it("usuario del cliente en el área interna → /portal", () => {
    expect(decideAccess(ctx("client", ["portal.view"]), { area: "internal" })).toEqual({
      redirect: "/portal",
    });
  });

  it("usuario interno en el portal → /dashboard", () => {
    expect(decideAccess(ctx("internal"), { area: "client" })).toEqual({ redirect: "/dashboard" });
  });

  it("usuario interno sin el permiso pedido → not_found", () => {
    expect(
      decideAccess(ctx("internal", ["orders.execute"]), {
        area: "internal",
        permission: "costs.view",
      }),
    ).toBe("not_found");
  });

  it("usuario del cliente sin el permiso pedido → not_found", () => {
    expect(
      decideAccess(ctx("client", ["portal.view"]), {
        area: "client",
        permission: "quotes.approve",
      }),
    ).toBe("not_found");
  });

  it("con el área y el permiso correctos → allow", () => {
    expect(decideAccess(ctx("internal"), { area: "internal" })).toBe("allow");
    expect(
      decideAccess(ctx("internal", ["costs.view"]), { area: "internal", permission: "costs.view" }),
    ).toBe("allow");
    expect(
      decideAccess(ctx("client", ["portal.view"]), { area: "client", permission: "portal.view" }),
    ).toBe("allow");
  });
});

describe("isPublicPath", () => {
  it.each([
    "/login",
    "/forgot-password",
    "/reset-password",
    "/accept-invite",
    "/auth/signout",
    "/auth/confirm",
    "/api/health",
    "/api/cron/daily",
  ])("%s es pública", (path) => {
    expect(isPublicPath(path)).toBe(true);
  });

  it.each([
    "/",
    "/dashboard",
    "/portal",
    "/settings/users",
    "/login-falso",
    "/api/v1/imports/clients",
  ])("%s es protegida", (path) => {
    expect(isPublicPath(path)).toBe(false);
  });
});

describe("proxy sin variables de Supabase", () => {
  it("responde 307 a /login?next=%2Fdashboard en vez de lanzar", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);

    const response = await proxy(new NextRequest("http://localhost/dashboard"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain("/login?next=%2Fdashboard");
  });

  it("deja pasar una ruta pública", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);

    const response = await proxy(new NextRequest("http://localhost/login"));

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });
});
