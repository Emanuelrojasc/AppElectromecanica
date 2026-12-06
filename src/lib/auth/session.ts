import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const ACTIVE_ORG_COOKIE = "mmi_org";

type Profile = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "email" | "full_name" | "user_type" | "client_id" | "locale" | "is_platform_admin"
>;

export type SessionOrg = { id: string; name: string; slug: string };

export type SessionContext = {
  user: User;
  profile: Profile;
  memberships: SessionOrg[];
  org: SessionOrg | null;
  permissions: Set<string>;
  can: (code: string) => boolean;
};

async function loadPermissions(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
  orgId: string,
): Promise<Set<string>> {
  const { data: userRoles } = await supabase
    .from("user_roles")
    .select("role_id, roles!inner(is_active)")
    .eq("user_id", userId)
    .eq("organization_id", orgId)
    .eq("is_active", true)
    .eq("roles.is_active", true);
  const roleIds = (userRoles ?? []).map((row) => row.role_id);
  if (roleIds.length === 0) return new Set();

  const { data: rolePermissions } = await supabase
    .from("role_permissions")
    .select("permission_code")
    .in("role_id", roleIds)
    .eq("is_active", true);
  return new Set((rolePermissions ?? []).map((row) => row.permission_code));
}

/**
 * Contexto de la sesión actual, una vez por solicitud. Usa getUser() (valida el token con Auth),
 * nunca getSession(). Devuelve null si no hay usuario.
 */
export const getSessionContext = cache(async (): Promise<SessionContext | null> => {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name, user_type, client_id, locale, is_platform_admin")
    .eq("id", user.id)
    .single();
  if (!profile) return null;

  const { data: membershipRows } = await supabase
    .from("organization_memberships")
    .select("organization_id, organizations!inner(id, name, slug)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .eq("is_active", true);
  const memberships: SessionOrg[] = (membershipRows ?? []).map((row) => ({
    id: row.organizations.id,
    name: row.organizations.name,
    slug: row.organizations.slug,
  }));

  const preferred = (await cookies()).get(ACTIVE_ORG_COOKIE)?.value;
  const org = memberships.find((m) => m.id === preferred) ?? memberships[0] ?? null;
  const permissions = org ? await loadPermissions(supabase, user.id, org.id) : new Set<string>();

  return {
    user,
    profile,
    memberships,
    org,
    permissions,
    can: (code: string) => permissions.has(code),
  };
});
