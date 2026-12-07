"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  type AddOrderPartInput,
  addOrderPartSchema,
  type CatalogPart,
  listOrderPartsSchema,
  type RemoveOrderPartInput,
  removeOrderPartSchema,
} from "@/lib/validation/parts";
import { requireAssignment } from "./assignment";

const copy = defineCopy({
  es: {
    notInProgress: "La orden no está en progreso.",
    part: "Elija un repuesto del catálogo.",
    quantity: "Escriba una cantidad mayor que 0, con hasta 2 decimales.",
  },
  en: {
    notInProgress: "The order is not in progress.",
    part: "Choose a part from the catalog.",
    quantity: "Enter a quantity greater than 0, with up to 2 decimals.",
  },
});

/** Exige que la orden esté en progreso (la RLS lo vuelve a exigir al escribir). */
async function isInProgress(orderId: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("work_orders")
    .select("status")
    .eq("id", orderId)
    .maybeSingle();
  return data?.status === "in_progress";
}

/** Catálogo activo para el técnico asignado: solo código, nombre y unidad, nunca costo ni precio. */
export async function listParts(input: { orderId: string }): Promise<Result<CatalogPart[]>> {
  const parsed = listOrderPartsSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");
  const assigned = await requireAssignment(parsed.data.orderId);
  if (!assigned) return fail("NOT_FOUND");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("parts")
    .select("id, code, name, unit")
    .eq("organization_id", assigned.orgId)
    .eq("is_active", true)
    .order("name");
  if (error) return toResultError(error);
  return ok(data ?? []);
}

/** Registra un repuesto usado; el trigger copia precio y costo vigentes. */
export async function addOrderPart(input: AddOrderPartInput): Promise<Result<{ id: string }>> {
  const c = copy[resolveLocale(await getLocale())];
  const parsed = addOrderPartSchema.safeParse(input);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      if (issue.path[0] === "partId") fields.partId = c.part;
      if (issue.path[0] === "quantity") fields.quantity = c.quantity;
    }
    return fail("VALIDATION_FAILED", Object.values(fields)[0], fields);
  }
  const assigned = await requireAssignment(parsed.data.orderId);
  if (!assigned) return fail("NOT_FOUND");
  if (!(await isInProgress(parsed.data.orderId))) return fail("FORBIDDEN", c.notInProgress);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_order_parts")
    .insert({
      organization_id: assigned.orgId,
      work_order_id: parsed.data.orderId,
      part_id: parsed.data.partId,
      quantity: parsed.data.quantity,
      // El trigger snapshot_part_price reemplaza precio y moneda por los vigentes del catálogo.
      unit_price_at_time: 0,
      currency: "CRC",
    })
    .select("id")
    .single();
  if (error || !data) return toResultError(error ?? {});
  revalidatePath(`/tech/orders/${parsed.data.orderId}`);
  return ok({ id: data.id });
}

/** Quita un repuesto de la orden: se desactiva, no se borra. */
export async function removeOrderPart(input: RemoveOrderPartInput): Promise<Result<void>> {
  const c = copy[resolveLocale(await getLocale())];
  const parsed = removeOrderPartSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");
  if (!(await requireAssignment(parsed.data.orderId))) return fail("NOT_FOUND");
  if (!(await isInProgress(parsed.data.orderId))) return fail("FORBIDDEN", c.notInProgress);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_order_parts")
    .update({ is_active: false })
    .eq("id", parsed.data.orderPartId)
    .eq("work_order_id", parsed.data.orderId)
    .select("id");
  if (error) return toResultError(error);
  if (!data || data.length === 0) return fail("NOT_FOUND");
  revalidatePath(`/tech/orders/${parsed.data.orderId}`);
  return ok();
}
