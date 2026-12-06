"use server";

import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  attributesFormValues,
  attributesSchema,
  type EquipmentInput,
  equipmentFormValues,
  equipmentSchema,
} from "@/lib/validation/equipment";

const copy = defineCopy({
  es: { duplicate: "Ya existe un equipo con ese código interno." },
  en: { duplicate: "Equipment with that internal code already exists." },
});

const isUuid = (value: string) => z.uuid().safeParse(value).success;

function toRow(input: EquipmentInput) {
  return {
    client_id: input.clientId,
    site_id: input.siteId,
    equipment_type_id: input.equipmentTypeId,
    internal_code: input.internalCode,
    location_detail: input.locationDetail ?? null,
    brand: input.brand ?? null,
    model: input.model ?? null,
    serial_number: input.serialNumber ?? null,
    installed_on: input.installedOn ?? null,
    last_maintenance_on: input.lastMaintenanceOn ?? null,
    preventive_frequency_days: input.preventiveFrequencyDays ?? null,
    status: input.status,
  };
}

async function validationFailed<T>(fields: Record<string, string>): Promise<Result<T>> {
  const t = await getTranslations("errors");
  return fail("VALIDATION_FAILED", t("VALIDATION_FAILED"), fields);
}

async function parseEquipment(formData: FormData): Promise<Result<EquipmentInput>> {
  const parsed = equipmentSchema.safeParse(equipmentFormValues(formData));
  if (parsed.success) return ok(parsed.data);
  const fields: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    // clientId y siteId salen del mismo select "location".
    const key = String(issue.path[0]);
    fields[key === "clientId" || key === "siteId" ? "location" : key] ??= issue.message;
  }
  return validationFailed(fields);
}

/** 23505 → código interno repetido; 23503 → sede o tipo de otra organización (se trata como 404). */
async function mapError<T>(error: { code?: string; message?: string }): Promise<Result<T>> {
  if (error.code === "23505") {
    return fail("CONFLICT", copy[resolveLocale(await getLocale())].duplicate);
  }
  if (error.code === "23503") return fail("NOT_FOUND");
  return toResultError(error);
}

/** Crea un equipo en la organización activa. Exige equipment.edit. */
export async function createEquipment(formData: FormData): Promise<Result<{ id: string }>> {
  const ctx = await requireInternal("equipment.edit");
  if (!ctx.org) return fail("NOT_FOUND");
  const input = await parseEquipment(formData);
  if (!input.ok) return input;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("equipment")
    .insert({ organization_id: ctx.org.id, ...toRow(input.data) })
    .select("id")
    .single();
  if (error || !data) return mapError(error ?? {});

  revalidatePath("/equipment");
  return ok({ id: data.id });
}

/** Actualiza un equipo de la organización activa. Exige equipment.edit. */
export async function updateEquipment(
  equipmentId: string,
  formData: FormData,
): Promise<Result<void>> {
  const ctx = await requireInternal("equipment.edit");
  if (!ctx.org || !isUuid(equipmentId)) return fail("NOT_FOUND");
  const input = await parseEquipment(formData);
  if (!input.ok) return input;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("equipment")
    .update(toRow(input.data))
    .eq("id", equipmentId)
    .eq("organization_id", ctx.org.id)
    .select("id");
  if (error) return mapError(error);
  if (!data || data.length === 0) return fail("NOT_FOUND");

  revalidatePath("/equipment");
  revalidatePath(`/equipment/${equipmentId}`);
  return ok();
}

/**
 * Guarda los datos de placa (upsert por equipo y punto de control). Solo acepta puntos `is_nameplate`
 * del tipo del equipo; un valor vacío no se guarda. Exige equipment.edit.
 */
export async function saveAttributes(
  equipmentId: string,
  formData: FormData,
): Promise<Result<void>> {
  const ctx = await requireInternal("equipment.edit");
  if (!ctx.org || !isUuid(equipmentId)) return fail("NOT_FOUND");
  const parsed = attributesSchema.safeParse(attributesFormValues(formData));
  if (!parsed.success) return validationFailed({});

  const supabase = await createSupabaseServerClient();
  const { data: equipment } = await supabase
    .from("equipment")
    .select("id, organization_id, equipment_type_id")
    .eq("id", equipmentId)
    .eq("organization_id", ctx.org.id)
    .maybeSingle();
  if (!equipment) return fail("NOT_FOUND");

  const { data: points, error: pointsError } = await supabase
    .from("equipment_type_control_points")
    .select("control_point_id")
    .eq("equipment_type_id", equipment.equipment_type_id)
    .eq("is_nameplate", true)
    .eq("is_active", true);
  if (pointsError) return toResultError(pointsError);
  const allowed = new Set((points ?? []).map((point) => point.control_point_id));
  const entries = Object.entries(parsed.data);
  if (entries.some(([id]) => !allowed.has(id))) return validationFailed({});

  const rows = entries
    .filter(([, value]) => value !== "")
    .map(([controlPointId, value]) => ({
      organization_id: equipment.organization_id,
      equipment_id: equipment.id,
      control_point_id: controlPointId,
      value,
    }));
  if (rows.length > 0) {
    const { error } = await supabase
      .from("equipment_attributes")
      .upsert(rows, { onConflict: "equipment_id,control_point_id" });
    if (error) return toResultError(error);
  }

  revalidatePath(`/equipment/${equipmentId}`);
  return ok();
}
