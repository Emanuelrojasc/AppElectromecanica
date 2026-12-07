"use server";

import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { type ZodType, z } from "zod";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  type ControlPointInput,
  controlPointFormValues,
  controlPointSchema,
  equipmentTypeFormValues,
  equipmentTypeSchema,
  typeControlPointFormValues,
  typeControlPointSchema,
} from "@/lib/validation/catalog";

const copy = defineCopy({
  es: { duplicateType: "Ya existe un tipo de equipo con ese código." },
  en: { duplicateType: "An equipment type with that code already exists." },
});

const TYPES_PATH = "/catalog/equipment-types";
const POINTS_PATH = "/catalog/control-points";
const isUuid = (value: string) => z.uuid().safeParse(value).success;

type DbError = { code?: string; message?: string };

async function parse<T>(schema: ZodType<T>, input: unknown): Promise<Result<T>> {
  const parsed = schema.safeParse(input);
  if (parsed.success) return ok(parsed.data);
  const fields: Record<string, string> = {};
  for (const issue of parsed.error.issues) fields[String(issue.path[0])] ??= issue.message;
  const t = await getTranslations("errors");
  return fail("VALIDATION_FAILED", t("VALIDATION_FAILED"), fields);
}

/** 23503: el tipo o el punto no son de la organización activa → 404, nunca detalle. */
async function mapError<T>(error: DbError, duplicateType = false): Promise<Result<T>> {
  if (error.code === "23503") return fail("NOT_FOUND");
  if (error.code === "23505" && duplicateType) {
    return fail("CONFLICT", copy[resolveLocale(await getLocale())].duplicateType);
  }
  return toResultError(error);
}

function pointRow(input: ControlPointInput) {
  return {
    name: input.name,
    data_type: input.dataType,
    unit: input.unit ?? null,
    min_value: input.minValue ?? null,
    max_value: input.maxValue ?? null,
    options: input.options ?? null,
  };
}

/** Crea un tipo de equipo en la organización activa. Exige templates.edit. */
export async function createEquipmentType(formData: FormData): Promise<Result<{ id: string }>> {
  const ctx = await requireInternal("templates.edit");
  if (!ctx.org) return fail("NOT_FOUND");
  const input = await parse(equipmentTypeSchema, equipmentTypeFormValues(formData));
  if (!input.ok) return input;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("equipment_types")
    .insert({ organization_id: ctx.org.id, ...input.data })
    .select("id")
    .single();
  if (error || !data) return mapError(error ?? {}, true);
  revalidatePath(TYPES_PATH);
  return ok({ id: data.id });
}

/** Cambia nombre y código de un tipo de equipo. Exige templates.edit. */
export async function updateEquipmentType(
  typeId: string,
  formData: FormData,
): Promise<Result<void>> {
  const ctx = await requireInternal("templates.edit");
  if (!ctx.org || !isUuid(typeId)) return fail("NOT_FOUND");
  const input = await parse(equipmentTypeSchema, equipmentTypeFormValues(formData));
  if (!input.ok) return input;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("equipment_types")
    .update(input.data)
    .eq("id", typeId)
    .eq("organization_id", ctx.org.id)
    .select("id");
  if (error) return mapError(error, true);
  if (!data || data.length === 0) return fail("NOT_FOUND");
  revalidatePath(TYPES_PATH);
  return ok();
}

/** Crea un punto de control en la organización activa. Exige templates.edit. */
export async function createControlPoint(formData: FormData): Promise<Result<{ id: string }>> {
  const ctx = await requireInternal("templates.edit");
  if (!ctx.org) return fail("NOT_FOUND");
  const input = await parse(controlPointSchema, controlPointFormValues(formData));
  if (!input.ok) return input;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("control_points")
    .insert({ organization_id: ctx.org.id, ...pointRow(input.data) })
    .select("id")
    .single();
  if (error || !data) return mapError(error ?? {});
  revalidatePath(POINTS_PATH);
  return ok({ id: data.id });
}

/** Actualiza un punto de control. Exige templates.edit. */
export async function updateControlPoint(
  pointId: string,
  formData: FormData,
): Promise<Result<void>> {
  const ctx = await requireInternal("templates.edit");
  if (!ctx.org || !isUuid(pointId)) return fail("NOT_FOUND");
  const input = await parse(controlPointSchema, controlPointFormValues(formData));
  if (!input.ok) return input;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("control_points")
    .update(pointRow(input.data))
    .eq("id", pointId)
    .eq("organization_id", ctx.org.id)
    .select("id");
  if (error) return mapError(error);
  if (!data || data.length === 0) return fail("NOT_FOUND");
  revalidatePath(POINTS_PATH);
  revalidatePath(TYPES_PATH);
  return ok();
}

/** Asocia un punto de control a un tipo (o lo reactiva) e indica si es dato de placa. Exige templates.edit. */
export async function linkControlPoint(formData: FormData): Promise<Result<void>> {
  const ctx = await requireInternal("templates.edit");
  if (!ctx.org) return fail("NOT_FOUND");
  const input = await parse(typeControlPointSchema, typeControlPointFormValues(formData));
  if (!input.ok) return input;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("equipment_type_control_points").upsert(
    {
      organization_id: ctx.org.id,
      equipment_type_id: input.data.equipmentTypeId,
      control_point_id: input.data.controlPointId,
      is_nameplate: input.data.isNameplate,
      is_active: true,
    },
    { onConflict: "equipment_type_id,control_point_id" },
  );
  if (error) return mapError(error);
  revalidatePath(TYPES_PATH);
  return ok();
}

/** Quita un punto de un tipo (is_active = false; no hay DELETE). Exige templates.edit. */
export async function unlinkControlPoint(linkId: string): Promise<Result<void>> {
  const ctx = await requireInternal("templates.edit");
  if (!ctx.org || !isUuid(linkId)) return fail("NOT_FOUND");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("equipment_type_control_points")
    .update({ is_active: false })
    .eq("id", linkId)
    .eq("organization_id", ctx.org.id)
    .select("id");
  if (error) return toResultError(error);
  if (!data || data.length === 0) return fail("NOT_FOUND");
  revalidatePath(TYPES_PATH);
  return ok();
}
