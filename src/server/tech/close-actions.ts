"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import type { OrderStatus } from "@/lib/orders/state-machine";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  type AddActivityInput,
  addActivitySchema,
  type CloseReadiness,
  type GeneralNotesInput,
  generalNotesSchema,
  orderIdSchema,
  type RemoveActivityInput,
  removeActivitySchema,
} from "@/lib/validation/tech";
import { transitionOrder } from "@/server/orders/actions";
import { requireAssignment } from "./assignment";

const copy = defineCopy({
  es: { description: "Describa la actividad.", pending: "Faltan pasos obligatorios." },
  en: { description: "Describe the activity.", pending: "Required steps are missing." },
});

function refresh(orderId: string) {
  revalidatePath(`/tech/orders/${orderId}`);
  revalidatePath("/tech");
}

/** Agrega una actividad realizada a la orden. */
export async function addActivity(input: AddActivityInput): Promise<Result<{ id: string }>> {
  const c = copy[resolveLocale(await getLocale())];
  const parsed = addActivitySchema.safeParse(input);
  if (!parsed.success)
    return fail("VALIDATION_FAILED", c.description, { description: c.description });
  const assigned = await requireAssignment(parsed.data.orderId);
  if (!assigned) return fail("NOT_FOUND");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_order_activities")
    .insert({
      organization_id: assigned.orgId,
      work_order_id: parsed.data.orderId,
      description: parsed.data.description,
    })
    .select("id")
    .single();
  if (error || !data) return toResultError(error ?? {});
  refresh(parsed.data.orderId);
  return ok({ id: data.id });
}

/** Quita una actividad: se desactiva, no se borra. */
export async function removeActivity(input: RemoveActivityInput): Promise<Result<void>> {
  const parsed = removeActivitySchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");
  if (!(await requireAssignment(parsed.data.orderId))) return fail("NOT_FOUND");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_order_activities")
    .update({ is_active: false })
    .eq("id", parsed.data.activityId)
    .eq("work_order_id", parsed.data.orderId)
    .select("id");
  if (error) return toResultError(error);
  if (!data || data.length === 0) return fail("NOT_FOUND");
  refresh(parsed.data.orderId);
  return ok();
}

/** Guarda las "Observaciones generales" de la orden (general_notes); vacío las borra. */
export async function saveGeneralNotes(input: GeneralNotesInput): Promise<Result<void>> {
  const parsed = generalNotesSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");
  if (!(await requireAssignment(parsed.data.orderId))) return fail("NOT_FOUND");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_orders")
    .update({ general_notes: parsed.data.notes || null })
    .eq("id", parsed.data.orderId)
    .select("id");
  if (error) return toResultError(error);
  if (!data || data.length === 0) return fail("NOT_FOUND");
  refresh(parsed.data.orderId);
  return ok();
}

/** Cuenta los obligatorios sin resultado y los pasos con foto requerida sin foto activa. */
export async function closeReadiness(input: { orderId: string }): Promise<Result<CloseReadiness>> {
  const parsed = orderIdSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");
  if (!(await requireAssignment(parsed.data.orderId))) return fail("NOT_FOUND");

  const supabase = await createSupabaseServerClient();
  const orderId = parsed.data.orderId;
  const [steps, results, photos] = await Promise.all([
    supabase
      .from("work_order_checklist_steps")
      .select("id, is_required, requires_photo")
      .eq("work_order_id", orderId),
    supabase.from("work_order_results").select("step_id").eq("work_order_id", orderId),
    supabase
      .from("work_order_photos")
      .select("step_id")
      .eq("work_order_id", orderId)
      .eq("is_active", true)
      .not("step_id", "is", null),
  ]);
  const error = steps.error ?? results.error ?? photos.error;
  if (error) return toResultError(error);

  const answered = new Set((results.data ?? []).map((row) => row.step_id));
  const photographed = new Set((photos.data ?? []).map((row) => row.step_id));
  const all = steps.data ?? [];
  return ok({
    missingResults: all.filter((s) => s.is_required && !answered.has(s.id)).length,
    missingPhotos: all.filter((s) => s.requires_photo && !photographed.has(s.id)).length,
  });
}

/** in_progress → completed; el trigger repite las verificaciones de obligatorios y fotos (MM002). */
export async function completeOrder(input: {
  orderId: string;
}): Promise<Result<{ status: OrderStatus }>> {
  const c = copy[resolveLocale(await getLocale())];
  const parsed = orderIdSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");
  if (!(await requireAssignment(parsed.data.orderId))) return fail("NOT_FOUND");

  const result = await transitionOrder({ orderId: parsed.data.orderId, to: "completed" });
  if (!result.ok) {
    return result.error.code === "PRECONDITION_FAILED"
      ? fail("PRECONDITION_FAILED", c.pending)
      : result;
  }
  refresh(parsed.data.orderId);
  return result;
}
