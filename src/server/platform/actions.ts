"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { siteEnv } from "@/lib/env";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  createOrganizationSchema,
  emailSenderSchema,
  organizationSettingsSchema,
  preventiveSettingsSchema,
} from "@/lib/validation/organizations";

type OrganizationUpdate = Database["public"]["Tables"]["organizations"]["Update"];

const copy = defineCopy({
  es: { forbiddenColumn: "No tiene permiso para cambiar ese dato." },
  en: { forbiddenColumn: "You do not have permission to change that data." },
});

/**
 * Invita al primer administrador con el rol admin. Misma lógica que inviteUser
 * (src/server/users/invite.ts), pero con el cliente admin: el superadmin no tiene users.manage.
 */
async function inviteFirstAdmin(organizationId: string, email: string): Promise<Result<void>> {
  const admin = createSupabaseAdminClient();
  const { data: role } = await admin
    .from("roles")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("system_key", "admin")
    .single();
  if (!role) return fail("INTERNAL");

  const token = randomBytes(32).toString("base64url");
  const { error } = await admin.from("invitations").insert({
    organization_id: organizationId,
    email,
    role_ids: [role.id],
    token_hash: createHash("sha256").update(token).digest("hex"),
  });
  if (error) return toResultError(error);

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
  return ok();
}

/** Crea una organización (los triggers siembran sus 6 roles) e invita a su administrador. */
export async function createOrganization(formData: FormData): Promise<Result<{ id: string }>> {
  const ctx = await requireInternal();
  if (!ctx.profile.is_platform_admin) return fail("NOT_FOUND");

  const parsed = createOrganizationSchema.safeParse({
    name: String(formData.get("name") ?? ""),
    slug: String(formData.get("slug") ?? ""),
    legalName: String(formData.get("legalName") ?? ""),
    taxId: String(formData.get("taxId") ?? ""),
    adminEmail: String(formData.get("adminEmail") ?? "").trim(),
  });
  if (!parsed.success) return fail("VALIDATION_FAILED");
  const { name, slug, legalName, taxId, adminEmail } = parsed.data;

  // Cliente de sesión: la política organizations_insert exige is_platform_admin.
  const supabase = await createSupabaseServerClient();
  const { data: org, error } = await supabase
    .from("organizations")
    .insert({ name, slug, legal_name: legalName ?? null, tax_id: taxId ?? null })
    .select("id")
    .single();
  if (error || !org) return toResultError(error ?? {});

  const invited = await inviteFirstAdmin(org.id, adminEmail);
  if (!invited.ok) return invited;

  revalidatePath("/platform/organizations");
  return ok({ id: org.id });
}

/** Configuración de la organización activa: todo con org.settings, solo los días con preventive.settings. */
export async function updateOrganizationSettings(formData: FormData): Promise<Result<void>> {
  const ctx = await requireInternal();
  if (!ctx.org) return fail("NOT_FOUND");
  const full = ctx.can("org.settings");
  if (!full && !ctx.can("preventive.settings")) return fail("NOT_FOUND");

  let values: OrganizationUpdate;
  if (full) {
    const parsed = organizationSettingsSchema.safeParse({
      taxRate: formData.get("taxRate"),
      gpsPolicy: formData.get("gpsPolicy"),
      preventiveLookaheadDays: formData.get("preventiveLookaheadDays"),
      lifespanWarnPct: formData.get("lifespanWarnPct"),
      lifespanCriticalPct: formData.get("lifespanCriticalPct"),
      complaintTargetHours: formData.get("complaintTargetHours"),
      notifyManagementOnFaultReport: formData.get("notifyManagementOnFaultReport") === "on",
      allowExampleProcedures: formData.get("allowExampleProcedures") === "on",
    });
    if (!parsed.success) return fail("VALIDATION_FAILED");
    const v = parsed.data;
    values = {
      tax_rate: v.taxRate,
      gps_policy: v.gpsPolicy,
      preventive_lookahead_days: v.preventiveLookaheadDays,
      lifespan_warn_pct: v.lifespanWarnPct,
      lifespan_critical_pct: v.lifespanCriticalPct,
      complaint_target_hours: v.complaintTargetHours,
      notify_management_on_fault_report: v.notifyManagementOnFaultReport,
      allow_example_procedures: v.allowExampleProcedures,
    };
  } else {
    const parsed = preventiveSettingsSchema.safeParse({
      preventiveLookaheadDays: formData.get("preventiveLookaheadDays"),
    });
    if (!parsed.success) return fail("VALIDATION_FAILED");
    values = { preventive_lookahead_days: parsed.data.preventiveLookaheadDays };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("organizations")
    .update(values)
    .eq("id", ctx.org.id)
    .select("id");
  if (error?.code === "MM011") {
    return fail("CONFLICT", copy[resolveLocale(await getLocale())].forbiddenColumn);
  }
  if (error) return toResultError(error);
  if (!data || data.length === 0) return fail("NOT_FOUND");

  revalidatePath("/settings/organization");
  return ok();
}

/** Remitente de correo de una organización. Solo el superadmin. */
export async function updateEmailSender(formData: FormData): Promise<Result<void>> {
  const ctx = await requireInternal();
  if (!ctx.profile.is_platform_admin) return fail("NOT_FOUND");

  const parsed = emailSenderSchema.safeParse({
    organizationId: String(formData.get("organizationId") ?? ""),
    emailFromName: String(formData.get("emailFromName") ?? ""),
    emailFromAddress: String(formData.get("emailFromAddress") ?? "").trim(),
    emailReplyTo: String(formData.get("emailReplyTo") ?? "").trim(),
  });
  if (!parsed.success) return fail("VALIDATION_FAILED");
  const v = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("organizations")
    .update({
      email_from_name: v.emailFromName ?? null,
      email_from_address: v.emailFromAddress ?? null,
      email_reply_to: v.emailReplyTo ?? null,
    })
    .eq("id", v.organizationId)
    .select("id");
  if (error) return toResultError(error);
  if (!data || data.length === 0) return fail("NOT_FOUND");

  revalidatePath("/platform/organizations");
  return ok();
}
