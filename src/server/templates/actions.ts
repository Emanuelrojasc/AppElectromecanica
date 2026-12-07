"use server";

import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { templateSchema, templateStepsSchema } from "@/lib/validation/catalog";

const copy = defineCopy({
  es: { published: "Esta versión ya está publicada. Cree un borrador para editarla." },
  en: { published: "This version is already published. Create a draft to edit it." },
});

const LIST_PATH = "/catalog/templates";
const isUuid = (value: string) => z.uuid().safeParse(value).success;

type DbError = { code?: string; message?: string };

/** MM010 → versión publicada; P0002 / 23503 → no existe en la organización (404). */
async function mapError<T>(error: DbError): Promise<Result<T>> {
  if (error.code === "MM010") {
    return fail("CONFLICT", copy[resolveLocale(await getLocale())].published);
  }
  if (error.code === "P0002" || error.code === "23503") return fail("NOT_FOUND");
  return toResultError(error);
}

async function validationFailed<T>(fields: Record<string, string>): Promise<Result<T>> {
  const t = await getTranslations("errors");
  return fail("VALIDATION_FAILED", t("VALIDATION_FAILED"), fields);
}

/** Crea una plantilla nueva (familia nueva, v1 en borrador). Exige templates.edit. */
export async function createTemplate(formData: FormData): Promise<Result<{ id: string }>> {
  const ctx = await requireInternal("templates.edit");
  if (!ctx.org) return fail("NOT_FOUND");
  const parsed = templateSchema.safeParse({
    name: String(formData.get("name") ?? ""),
    equipmentTypeId: String(formData.get("equipmentTypeId") ?? ""),
  });
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0])] ??= issue.message;
    return validationFailed(fields);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("maintenance_templates")
    .insert({
      organization_id: ctx.org.id,
      name: parsed.data.name,
      equipment_type_id: parsed.data.equipmentTypeId,
    })
    .select("id")
    .single();
  if (error || !data) return mapError(error ?? {});
  revalidatePath(LIST_PATH);
  return ok({ id: data.id });
}

/**
 * Reemplaza los pasos de un borrador por `steps`, en ese orden. Sin DELETE en la tabla: actualiza por
 * posición (upsert) y desactiva las posiciones que sobran. Fuera de borrador el trigger da MM010.
 */
export async function saveSteps(templateId: string, steps: unknown): Promise<Result<void>> {
  const ctx = await requireInternal("templates.edit");
  if (!ctx.org || !isUuid(templateId)) return fail("NOT_FOUND");
  const parsed = templateStepsSchema.safeParse(steps);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.length > 1 ? String(issue.path[1]) : "steps";
      fields[key] ??= issue.message;
    }
    return validationFailed(fields);
  }

  const supabase = await createSupabaseServerClient();
  const { data: template } = await supabase
    .from("maintenance_templates")
    .select("id, organization_id")
    .eq("id", templateId)
    .eq("organization_id", ctx.org.id)
    .maybeSingle();
  if (!template) return fail("NOT_FOUND");

  const rows = parsed.data.map((step, index) => ({
    organization_id: template.organization_id,
    template_id: template.id,
    position: index + 1,
    control_point_id: step.controlPointId,
    instruction: step.instruction,
    is_required: step.isRequired,
    requires_photo: step.requiresPhoto,
    is_active: true,
  }));
  const { error } = await supabase
    .from("maintenance_template_steps")
    .upsert(rows, { onConflict: "template_id,position" });
  if (error) return mapError(error);

  const { error: trimError } = await supabase
    .from("maintenance_template_steps")
    .update({ is_active: false })
    .eq("template_id", template.id)
    .gt("position", rows.length)
    .eq("is_active", true);
  if (trimError) return mapError(trimError);

  revalidatePath(`${LIST_PATH}/${template.id}`);
  return ok();
}

/**
 * `publish_template`: un borrador pasa a activo (y retira el anterior); una versión activa genera un
 * borrador nuevo. Devuelve el id resultante. Exige templates.edit.
 */
export async function publishTemplate(templateId: string): Promise<Result<{ id: string }>> {
  const ctx = await requireInternal("templates.edit");
  if (!ctx.org || !isUuid(templateId)) return fail("NOT_FOUND");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("publish_template", { p_template: templateId });
  if (error || !data) return mapError(error ?? {});

  revalidatePath(LIST_PATH);
  revalidatePath(`${LIST_PATH}/${templateId}`);
  return ok({ id: data });
}
