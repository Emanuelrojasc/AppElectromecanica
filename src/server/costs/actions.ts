"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { requireInternal } from "@/lib/auth/guards";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { billingSchema, COST_MESSAGES, costRateSchema, laborSchema } from "@/lib/validation/costs";

type Issue = { path: PropertyKey[]; message: string };

async function validationFailed(issues: Issue[]) {
  const fields: Record<string, string> = {};
  for (const issue of issues) fields[String(issue.path[0] ?? "form")] ??= issue.message;
  const t = await getTranslations("errors");
  return fail<never>("VALIDATION_FAILED", t("VALIDATION_FAILED"), fields);
}

/** Tarifa por hora de un miembro de la organización (costs.view). Las horas ya registradas conservan su snapshot. */
export async function setCostRate(
  userId: string,
  hourlyCost: string | number,
  currency: string,
): Promise<Result<void>> {
  const ctx = await requireInternal("costs.view");
  if (!ctx.org) return fail("NOT_FOUND");
  const parsed = costRateSchema.safeParse({ userId, hourlyCost, currency });
  if (!parsed.success) return validationFailed(parsed.error.issues);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("user_cost_rates").upsert(
    {
      organization_id: ctx.org.id,
      user_id: parsed.data.userId,
      hourly_cost: parsed.data.hourlyCost,
      currency: parsed.data.currency,
      is_active: true,
    },
    { onConflict: "organization_id,user_id" },
  );
  // Sin membresía en la organización la FK compuesta falla: el usuario no existe para esta organización.
  if (error?.code === "23503") return fail("NOT_FOUND");
  if (error) return toResultError(error);
  revalidatePath("/orders", "layout");
  return ok();
}

/** Horas de un técnico asignado a la orden (orders.assign); el trigger guarda la tarifa vigente. */
export async function addLabor(
  orderId: string,
  userId: string,
  hours: string | number,
): Promise<Result<{ id: string }>> {
  const ctx = await requireInternal("orders.assign");
  if (!ctx.org) return fail("NOT_FOUND");
  const parsed = laborSchema.safeParse({ orderId, userId, hours });
  if (!parsed.success) return validationFailed(parsed.error.issues);

  const supabase = await createSupabaseServerClient();
  const { data: assignment } = await supabase
    .from("work_order_assignments")
    .select("id")
    .eq("work_order_id", parsed.data.orderId)
    .eq("user_id", parsed.data.userId)
    .eq("is_active", true)
    .maybeSingle();
  if (!assignment) {
    return fail("VALIDATION_FAILED", COST_MESSAGES.notAssigned, {
      userId: COST_MESSAGES.notAssigned,
    });
  }

  const { data, error } = await supabase
    .from("work_order_labor")
    .insert({
      organization_id: ctx.org.id,
      work_order_id: parsed.data.orderId,
      user_id: parsed.data.userId,
      hours: parsed.data.hours,
    })
    .select("id")
    .single();
  if (error?.code === "23503") return fail("NOT_FOUND");
  if (error || !data) return toResultError(error ?? {});
  revalidatePath(`/orders/${parsed.data.orderId}/costs`);
  return ok({ id: data.id });
}

/**
 * Registro de facturación NO fiscal (costs.view): la factura electrónica se emite fuera de MMI y aquí solo se anota
 * su referencia, que es obligatoria.
 */
export async function addBillingRecord(
  orderId: string,
  amount: string | number,
  currency: string,
  externalInvoiceRef: string,
  billedOn: string,
): Promise<Result<{ id: string }>> {
  const ctx = await requireInternal("costs.view");
  if (!ctx.org) return fail("NOT_FOUND");
  const parsed = billingSchema.safeParse({
    orderId,
    amount,
    currency,
    externalInvoiceRef,
    billedOn,
  });
  if (!parsed.success) return validationFailed(parsed.error.issues);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("billing_records")
    .insert({
      organization_id: ctx.org.id,
      work_order_id: parsed.data.orderId,
      amount: parsed.data.amount,
      currency: parsed.data.currency,
      external_invoice_ref: parsed.data.externalInvoiceRef,
      billed_on: parsed.data.billedOn,
    })
    .select("id")
    .single();
  if (error?.code === "23503") return fail("NOT_FOUND");
  if (error || !data) return toResultError(error ?? {});
  revalidatePath(`/orders/${parsed.data.orderId}/costs`);
  return ok({ id: data.id });
}
