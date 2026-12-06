"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { requireInternal } from "@/lib/auth/guards";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const createRoleSchema = z.object({
  name: z.string().trim().min(1).max(80),
  scope: z.enum(["internal", "client"]),
});

const permissionsSchema = z.object({
  roleId: z.uuid(),
  codes: z.array(z.string().regex(/^[a-z_]+\.[a-z_]+$/)),
});

export type RoleFormState = Result<void> | null;

/** Crea un rol propio en la organización activa. Exige roles.manage. */
export async function createRole(_prev: RoleFormState, formData: FormData): Promise<RoleFormState> {
  const ctx = await requireInternal("roles.manage");
  if (!ctx.org) return fail("FORBIDDEN");

  const parsed = createRoleSchema.safeParse({
    name: String(formData.get("name") ?? ""),
    scope: formData.get("scope"),
  });
  if (!parsed.success) {
    const t = await getTranslations("errors");
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0])] = t("VALIDATION_FAILED");
    return fail("VALIDATION_FAILED", t("VALIDATION_FAILED"), fields);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("roles").insert({
    organization_id: ctx.org.id,
    name: parsed.data.name,
    scope: parsed.data.scope,
  });
  if (error) return toResultError(error);

  revalidatePath("/settings/roles");
  return ok();
}

/**
 * Deja al rol exactamente con `codes`: inserta los que faltan, reactiva los inactivos y desactiva los
 * sobrantes. Un permiso de otro alcance → CONFLICT (MM006).
 */
export async function setRolePermissions(roleId: string, codes: string[]): Promise<Result<void>> {
  const ctx = await requireInternal("roles.manage");
  if (!ctx.org) return fail("FORBIDDEN");

  const parsed = permissionsSchema.safeParse({ roleId, codes });
  if (!parsed.success) return fail("VALIDATION_FAILED");
  const wanted = new Set(parsed.data.codes);

  const supabase = await createSupabaseServerClient();
  const { data: role } = await supabase
    .from("roles")
    .select("id")
    .eq("id", parsed.data.roleId)
    .eq("organization_id", ctx.org.id)
    .maybeSingle();
  if (!role) return fail("NOT_FOUND");

  const { data: existing, error: readError } = await supabase
    .from("role_permissions")
    .select("id, permission_code, is_active")
    .eq("role_id", role.id);
  if (readError) return toResultError(readError);

  const rows = existing ?? [];
  const known = new Set(rows.map((row) => row.permission_code));
  const toInsert = [...wanted].filter((code) => !known.has(code));
  const toActivate = rows.filter((row) => !row.is_active && wanted.has(row.permission_code));
  const toDeactivate = rows.filter((row) => row.is_active && !wanted.has(row.permission_code));

  if (toInsert.length > 0) {
    const { error } = await supabase.from("role_permissions").insert(
      toInsert.map((code) => ({
        organization_id: ctx.org?.id ?? "",
        role_id: role.id,
        permission_code: code,
      })),
    );
    if (error) return toResultError(error);
  }
  for (const [list, isActive] of [
    [toActivate, true],
    [toDeactivate, false],
  ] as const) {
    if (list.length === 0) continue;
    const { error } = await supabase
      .from("role_permissions")
      .update({ is_active: isActive })
      .in(
        "id",
        list.map((row) => row.id),
      );
    if (error) return toResultError(error);
  }

  revalidatePath("/settings/roles");
  return ok();
}

/** Envoltorio para el formulario de permisos (useActionState). */
export async function saveRolePermissions(
  _prev: RoleFormState,
  formData: FormData,
): Promise<RoleFormState> {
  return setRolePermissions(
    String(formData.get("roleId") ?? ""),
    formData.getAll("codes").map(String),
  );
}

/** Desactiva un rol propio. Un rol de sistema → CONFLICT (MM010). */
export async function deactivateRole(roleId: string): Promise<Result<void>> {
  const ctx = await requireInternal("roles.manage");
  if (!ctx.org) return fail("FORBIDDEN");
  if (!z.uuid().safeParse(roleId).success) return fail("VALIDATION_FAILED");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("roles")
    .update({ is_active: false })
    .eq("id", roleId)
    .eq("organization_id", ctx.org.id)
    .select("id");
  if (error) return toResultError(error);
  if (!data || data.length === 0) return fail("NOT_FOUND");

  revalidatePath("/settings/roles");
  return ok();
}
