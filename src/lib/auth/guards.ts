import { notFound, redirect } from "next/navigation";
import { getSessionContext, type SessionContext } from "@/lib/auth/session";

export type AccessRule = { area: "internal" | "client"; permission?: string };
export type AccessDecision = "allow" | "not_found" | { redirect: string };

type AccessContext = {
  profile: Pick<SessionContext["profile"], "user_type">;
  can: (code: string) => boolean;
} | null;

/**
 * Decisión pura de acceso. Sin sesión → login; área equivocada → la casa del usuario;
 * sin el permiso pedido → 404 (nunca 403 con detalle).
 */
export function decideAccess(ctx: AccessContext, rule: AccessRule): AccessDecision {
  if (!ctx) return { redirect: "/login" };

  const isClient = ctx.profile.user_type === "client";
  if (rule.area === "internal" && isClient) return { redirect: "/portal" };
  if (rule.area === "client" && !isClient) return { redirect: "/dashboard" };

  if (rule.permission && !ctx.can(rule.permission)) return "not_found";
  return "allow";
}

function enforce(ctx: SessionContext | null, rule: AccessRule): SessionContext {
  const decision = decideAccess(ctx, rule);
  if (decision === "not_found") notFound();
  if (decision !== "allow") redirect(decision.redirect);
  // decideAccess solo devuelve "allow" con sesión.
  return ctx as SessionContext;
}

/** Exige una sesión válida, de cualquier tipo de usuario. */
export async function requireUser(): Promise<SessionContext> {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  return ctx;
}

/** Área interna; con `permission`, además exige ese permiso en la organización activa. */
export async function requireInternal(permission?: string): Promise<SessionContext> {
  return enforce(await getSessionContext(), { area: "internal", permission });
}

/** Portal del cliente; con `permission`, además exige ese permiso. */
export async function requireClient(permission?: string): Promise<SessionContext> {
  return enforce(await getSessionContext(), { area: "client", permission });
}
