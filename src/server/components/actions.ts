"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { requireInternal } from "@/lib/auth/guards";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  componentTemplateFormValues,
  componentTemplateSchema,
  componentTemplateUpdateSchema,
  equipmentComponentFormValues,
  equipmentComponentSchema,
} from "@/lib/validation/components";

const LIST_PATH = "/catalog/components";
const isUuid = (value: string) => z.uuid().safeParse(value).success;

type DbError = { code?: string; message?: string };

/** 23503 (padre de otra organización o inexistente) y P0002 → 404; el resto, por toResultError. */
function mapError<T>(error: DbError): Result<T> {
  if (error.code === "P0002" || error.code === "23503") return fail("NOT_FOUND");
  return toResultError(error);
}

async function validationFailed<T>(issues: z.core.$ZodIssue[]): Promise<Result<T>> {
  const fields: Record<string, string> = {};
  for (const issue of issues) fields[String(issue.path[0])] ??= issue.message;
  const t = await getTranslations("errors");
  return fail("VALIDATION_FAILED", t("VALIDATION_FAILED"), fields);
}

/** Crea una plantilla de componente para un tipo de equipo. Exige templates.edit. */
export async function createComponentTemplate(formData: FormData): Promise<Result<{ id: string }>> {
  const ctx = await requireInternal("templates.edit");
  if (!ctx.org) return fail("NOT_FOUND");
  const parsed = componentTemplateSchema.safeParse(componentTemplateFormValues(formData));
  if (!parsed.success) return validationFailed(parsed.error.issues);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("component_templates")
    .insert({
      organization_id: ctx.org.id,
      equipment_type_id: parsed.data.equipmentTypeId,
      name: parsed.data.name,
      default_life_years: parsed.data.defaultLifeYears ?? null,
    })
    .select("id")
    .single();
  if (error || !data) return mapError(error ?? {});
  revalidatePath(LIST_PATH);
  return ok({ id: data.id });
}

/** Cambia nombre y vida útil por defecto de una plantilla de componente. Exige templates.edit. */
export async function updateComponentTemplate(
  templateId: string,
  formData: FormData,
): Promise<Result<void>> {
  const ctx = await requireInternal("templates.edit");
  if (!ctx.org || !isUuid(templateId)) return fail("NOT_FOUND");
  const parsed = componentTemplateUpdateSchema.safeParse(componentTemplateFormValues(formData));
  if (!parsed.success) return validationFailed(parsed.error.issues);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("component_templates")
    .update({ name: parsed.data.name, default_life_years: parsed.data.defaultLifeYears ?? null })
    .eq("id", templateId)
    .eq("organization_id", ctx.org.id)
    .eq("is_active", true)
    .select("id");
  if (error) return mapError(error);
  if (!data || data.length === 0) return fail("NOT_FOUND");
  revalidatePath(LIST_PATH);
  return ok();
}

/**
 * Agrega un componente a un equipo. Sin vida útil propia toma la de la plantilla elegida; la fecha de
 * referencia de vida es la de instalación. Exige equipment.edit.
 */
export async function addEquipmentComponent(
  equipmentId: string,
  formData: FormData,
): Promise<Result<{ id: string }>> {
  const ctx = await requireInternal("equipment.edit");
  if (!ctx.org || !isUuid(equipmentId)) return fail("NOT_FOUND");
  const parsed = equipmentComponentSchema.safeParse(equipmentComponentFormValues(formData));
  if (!parsed.success) return validationFailed(parsed.error.issues);

  const supabase = await createSupabaseServerClient();
  let expectedLife = parsed.data.expectedLifeYears ?? null;
  if (expectedLife === null && parsed.data.componentTemplateId) {
    const { data: template } = await supabase
      .from("component_templates")
      .select("default_life_years")
      .eq("id", parsed.data.componentTemplateId)
      .eq("organization_id", ctx.org.id)
      .maybeSingle();
    if (!template) return fail("NOT_FOUND");
    expectedLife = template.default_life_years;
  }

  const { data, error } = await supabase
    .from("equipment_components")
    .insert({
      organization_id: ctx.org.id,
      equipment_id: equipmentId,
      component_template_id: parsed.data.componentTemplateId ?? null,
      name: parsed.data.name,
      manufacturer: parsed.data.manufacturer ?? null,
      model: parsed.data.model ?? null,
      installed_on: parsed.data.installedOn ?? null,
      expected_life_years: expectedLife,
      life_source: parsed.data.lifeSource ?? null,
      life_reference_date: parsed.data.installedOn ?? null,
    })
    .select("id")
    .single();
  if (error || !data) return mapError(error ?? {});
  revalidatePath(`/equipment/${equipmentId}`);
  return ok({ id: data.id });
}
