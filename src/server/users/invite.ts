"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { requireInternal } from "@/lib/auth/guards";
import { siteEnv } from "@/lib/env";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const inviteSchema = z.object({
  email: z.email().transform((value) => value.toLowerCase()),
  roleIds: z.array(z.uuid()).min(1),
  clientId: z.uuid().optional(),
});

export type InviteState = Result<{ email: string }> | null;

/** Invita a un usuario a la organización activa. Exige users.manage. */
export async function inviteUser(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const ctx = await requireInternal("users.manage");
  if (!ctx.org) return fail("FORBIDDEN");

  const parsed = inviteSchema.safeParse({
    email: String(formData.get("email") ?? "").trim(),
    roleIds: formData.getAll("roleIds").map(String),
    clientId: formData.get("clientId") ? String(formData.get("clientId")) : undefined,
  });
  if (!parsed.success) {
    const t = await getTranslations("errors");
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0])] = t("VALIDATION_FAILED");
    return fail("VALIDATION_FAILED", t("VALIDATION_FAILED"), fields);
  }
  const { email, roleIds, clientId } = parsed.data;

  // El token en claro solo viaja en el enlace; en la base queda su SHA-256 hex.
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("invitations").insert({
    organization_id: ctx.org.id,
    email,
    role_ids: roleIds,
    client_id: clientId ?? null,
    token_hash: tokenHash,
  });
  if (error) return toResultError(error);

  // Permiso ya verificado (guard + RLS del insert): el cliente admin solo para Auth.
  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("profiles")
    .select("id")
    .eq("email", email)
    .maybeSingle();
  if (!existing) {
    const { error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${siteEnv().NEXT_PUBLIC_SITE_URL}/accept-invite?token=${token}`,
    });
    if (inviteError) return fail("INTERNAL");
  }
  // Si el usuario ya existe, el aviso por correo llega en el paso 40.

  revalidatePath("/settings/users");
  return ok({ email });
}

const membershipSchema = z.object({
  membershipId: z.uuid(),
  status: z.enum(["active", "suspended"]),
});

/** Suspende o reactiva una membresía de la organización activa. Exige users.manage. */
export async function setMembershipStatus(
  membershipId: string,
  status: "active" | "suspended",
): Promise<Result<void>> {
  const ctx = await requireInternal("users.manage");
  if (!ctx.org) return fail("FORBIDDEN");

  const parsed = membershipSchema.safeParse({ membershipId, status });
  if (!parsed.success) return fail("VALIDATION_FAILED");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("organization_memberships")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.membershipId)
    .eq("organization_id", ctx.org.id)
    .select("id");
  if (error) return toResultError(error);
  if (!data || data.length === 0) return fail("NOT_FOUND");

  revalidatePath("/settings/users");
  return ok();
}
