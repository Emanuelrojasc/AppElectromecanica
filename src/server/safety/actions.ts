"use server";

import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  safetyProcedureSchema,
  safetyStepSchema,
  safetyStepsSchema,
} from "@/lib/validation/safety";

const copy = defineCopy({
  es: {
    forbidden: "Solo una persona con permiso de aprobación puede aprobar procedimientos.",
    immutable: "Esta versión ya no es un borrador. Cree una versión nueva para cambiarla.",
  },
  en: {
    forbidden: "Only a person with approval permission can approve procedures.",
    immutable: "This version is no longer a draft. Create a new version to change it.",
  },
});

const LIST_PATH = "/catalog/safety";
const isUuid = (value: string) => z.uuid().safeParse(value).success;

type DbError = { code?: string; message?: string };

/** MM012 → sin permiso de aprobación; MM010 → no es borrador; P0002 / 23503 → 404. */
async function mapError<T>(error: DbError): Promise<Result<T>> {
  const c = copy[resolveLocale(await getLocale())];
  if (error.code === "MM012") return fail("FORBIDDEN", c.forbidden);
  if (error.code === "MM010") return fail("CONFLICT", c.immutable);
  if (error.code === "P0002" || error.code === "23503") return fail("NOT_FOUND");
  return toResultError(error);
}

async function validationFailed<T>(issues: z.core.$ZodIssue[], depth = 0): Promise<Result<T>> {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.length > depth ? String(issue.path[depth]) : "steps";
    fields[key] ??= issue.message;
  }
  const t = await getTranslations("errors");
  return fail("VALIDATION_FAILED", t("VALIDATION_FAILED"), fields);
}

/** Crea un procedimiento con su versión 1 en borrador. Exige templates.edit. */
export async function createProcedure(formData: FormData): Promise<Result<{ versionId: string }>> {
  const ctx = await requireInternal("templates.edit");
  if (!ctx.org) return fail("NOT_FOUND");
  const parsed = safetyProcedureSchema.safeParse({
    name: String(formData.get("name") ?? ""),
    equipmentTypeId: String(formData.get("equipmentTypeId") ?? ""),
    maintenanceKind: String(formData.get("maintenanceKind") ?? ""),
  });
  if (!parsed.success) return validationFailed(parsed.error.issues);

  const supabase = await createSupabaseServerClient();
  const { data: procedure, error } = await supabase
    .from("safety_procedure_templates")
    .insert({
      organization_id: ctx.org.id,
      name: parsed.data.name,
      equipment_type_id: parsed.data.equipmentTypeId ?? null,
      maintenance_kind: parsed.data.maintenanceKind,
    })
    .select("id")
    .single();
  if (error || !procedure) return mapError(error ?? {});

  const { data: version, error: versionError } = await supabase
    .from("safety_procedure_versions")
    .insert({ organization_id: ctx.org.id, template_id: procedure.id, version: 1 })
    .select("id")
    .single();
  if (versionError || !version) return mapError(versionError ?? {});

  revalidatePath(LIST_PATH);
  return ok({ versionId: version.id });
}

/**
 * Crea un borrador nuevo del procedimiento copiando los pasos y riesgos de su última versión. Si ya
 * existe un borrador, lo devuelve. Exige templates.edit.
 */
export async function createVersion(templateId: string): Promise<Result<{ versionId: string }>> {
  const ctx = await requireInternal("templates.edit");
  if (!ctx.org || !isUuid(templateId)) return fail("NOT_FOUND");

  const supabase = await createSupabaseServerClient();
  const { data: versions } = await supabase
    .from("safety_procedure_versions")
    .select("id, version, status, declared_risks")
    .eq("template_id", templateId)
    .eq("organization_id", ctx.org.id)
    .eq("is_active", true)
    .order("version", { ascending: false });
  const latest = versions?.[0];
  if (!latest) return fail("NOT_FOUND");
  const draft = versions?.find((v) => v.status === "draft");
  if (draft) return ok({ versionId: draft.id });

  const { data: created, error } = await supabase
    .from("safety_procedure_versions")
    .insert({
      organization_id: ctx.org.id,
      template_id: templateId,
      version: latest.version + 1,
      declared_risks: latest.declared_risks,
    })
    .select("id")
    .single();
  if (error || !created) return mapError(error ?? {});

  const { data: steps } = await supabase
    .from("safety_procedure_steps")
    .select("position, kind, instruction, requires_evidence, is_critical, response_type")
    .eq("version_id", latest.id)
    .eq("is_active", true)
    .order("position");
  if (steps && steps.length > 0) {
    const { error: copyError } = await supabase.from("safety_procedure_steps").insert(
      steps.map((step) => ({
        ...step,
        organization_id: ctx.org?.id ?? "",
        version_id: created.id,
      })),
    );
    if (copyError) return mapError(copyError);
  }

  revalidatePath(LIST_PATH);
  return ok({ versionId: created.id });
}

/**
 * Reemplaza los pasos de un borrador por `steps`, en ese orden. Sin DELETE en la tabla: upsert por
 * posición y desactiva las posiciones que sobran. Fuera de borrador el trigger da MM010.
 */
export async function saveSafetySteps(versionId: string, steps: unknown): Promise<Result<void>> {
  const ctx = await requireInternal("templates.edit");
  if (!ctx.org || !isUuid(versionId)) return fail("NOT_FOUND");
  const parsed = safetyStepsSchema.safeParse(steps);
  if (!parsed.success) return validationFailed(parsed.error.issues, 1);

  const supabase = await createSupabaseServerClient();
  const { data: version } = await supabase
    .from("safety_procedure_versions")
    .select("id, organization_id")
    .eq("id", versionId)
    .eq("organization_id", ctx.org.id)
    .eq("is_active", true)
    .maybeSingle();
  if (!version) return fail("NOT_FOUND");

  const rows = parsed.data.map((step, index) => ({
    organization_id: version.organization_id,
    version_id: version.id,
    position: index + 1,
    kind: step.kind,
    instruction: step.instruction,
    requires_evidence: step.requiresEvidence,
    is_critical: step.isCritical,
    response_type: step.responseType,
    is_active: true,
  }));
  const { error } = await supabase
    .from("safety_procedure_steps")
    .upsert(rows, { onConflict: "version_id,position" });
  if (error) return mapError(error);

  const { error: trimError } = await supabase
    .from("safety_procedure_steps")
    .update({ is_active: false })
    .eq("version_id", version.id)
    .gt("position", rows.length)
    .eq("is_active", true);
  if (trimError) return mapError(trimError);

  revalidatePath(`${LIST_PATH}/${version.id}`);
  return ok();
}

/** Agrega un paso al final de un borrador (formulario de la página de versión). Exige templates.edit. */
export async function addSafetyStep(versionId: string, formData: FormData): Promise<Result<void>> {
  const ctx = await requireInternal("templates.edit");
  if (!ctx.org || !isUuid(versionId)) return fail("NOT_FOUND");
  const parsed = safetyStepSchema.safeParse({
    kind: String(formData.get("kind") ?? ""),
    instruction: String(formData.get("instruction") ?? ""),
    requiresEvidence: formData.get("requiresEvidence") === "on",
    isCritical: formData.get("isCritical") === "on",
    responseType: String(formData.get("responseType") ?? ""),
  });
  if (!parsed.success) return validationFailed(parsed.error.issues);

  const supabase = await createSupabaseServerClient();
  const { data: current } = await supabase
    .from("safety_procedure_steps")
    .select("kind, instruction, requires_evidence, is_critical, response_type")
    .eq("version_id", versionId)
    .eq("organization_id", ctx.org.id)
    .eq("is_active", true)
    .order("position");
  const existing = (current ?? []).map((step) => ({
    kind: step.kind,
    instruction: step.instruction,
    requiresEvidence: step.requires_evidence,
    isCritical: step.is_critical,
    responseType: step.response_type,
  }));
  return saveSafetySteps(versionId, [...existing, parsed.data]);
}

/** `approve_safety_version`: aprueba el borrador y retira la versión aprobada anterior. */
export async function approveVersion(versionId: string): Promise<Result<{ versionId: string }>> {
  const ctx = await requireInternal();
  if (!ctx.org || !isUuid(versionId)) return fail("NOT_FOUND");
  if (!ctx.can("safety.approve")) return mapError({ code: "MM012" });

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("approve_safety_version", { p_version: versionId });
  if (error || !data) return mapError(error ?? {});

  revalidatePath(LIST_PATH);
  revalidatePath(`${LIST_PATH}/${versionId}`);
  return ok({ versionId: data });
}
