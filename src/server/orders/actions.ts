"use server";

import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import type { z } from "zod";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import type { OrderStatus } from "@/lib/orders/state-machine";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  type CreateWorkOrderInput,
  createWorkOrderSchema,
  type TransitionInput,
  transitionSchema,
} from "@/lib/validation/orders";

const copy = defineCopy({
  es: {
    noSafety:
      "No hay un procedimiento de seguridad aprobado y utilizable para este tipo de equipo.",
    criticalSafety: "Complete los pasos críticos de seguridad.",
    requiredSteps: "Faltan pasos obligatorios del checklist.",
    approval: "Falta la aprobación del cliente o la autorización.",
    invalidTransition: "Ese cambio de estado no está permitido.",
    otherSite: "Todos los equipos deben ser de la sede elegida.",
  },
  en: {
    noSafety: "There is no approved and usable safety procedure for this equipment type.",
    criticalSafety: "Complete the critical safety steps.",
    requiredSteps: "Required checklist steps are missing.",
    approval: "Client approval or authorization is missing.",
    invalidTransition: "That status change is not allowed.",
    otherSite: "All equipment must belong to the selected site.",
  },
});

type DbError = { code?: string; message?: string };

/** SQLSTATE de create_work_order / validate_transition → Result con el mensaje para el usuario. */
async function mapError<T>(error: DbError): Promise<Result<T>> {
  const c = copy[resolveLocale(await getLocale())];
  const message = error.message ?? "";
  switch (error.code) {
    case "MM004":
      return fail("PRECONDITION_FAILED", c.noSafety);
    case "MM002":
      if (message.includes("critical safety")) return fail("PRECONDITION_FAILED", c.criticalSafety);
      if (message.includes("checklist")) return fail("PRECONDITION_FAILED", c.requiredSteps);
      return fail("PRECONDITION_FAILED", c.approval);
    case "MM001":
      return fail("INVALID_TRANSITION", c.invalidTransition);
    case "MM006":
      return fail("CONFLICT", c.otherSite);
    case "P0002":
    case "23503":
      return fail("NOT_FOUND");
    default:
      return toResultError(error);
  }
}

async function validationFailed<T>(issues: z.core.$ZodIssue[]): Promise<Result<T>> {
  const fields: Record<string, string> = {};
  for (const issue of issues) fields[String(issue.path[0] ?? "form")] ??= issue.message;
  const t = await getTranslations("errors");
  return fail("VALIDATION_FAILED", t("VALIDATION_FAILED"), fields);
}

/**
 * Crea una orden con sus equipos, snapshot de checklist y seguridad, y cuadrilla (RPC create_work_order).
 * Exige orders.create (preventiva) o corrective.create (correctiva); con cuadrilla, también orders.assign.
 */
export async function createWorkOrder(
  input: CreateWorkOrderInput,
): Promise<Result<{ id: string; number: string }>> {
  const ctx = await requireInternal();
  if (!ctx.org) return fail("NOT_FOUND");
  const parsed = createWorkOrderSchema.safeParse(input);
  if (!parsed.success) return validationFailed(parsed.error.issues);
  const data = parsed.data;
  if (!ctx.can(data.kind === "preventive" ? "orders.create" : "corrective.create")) {
    return fail("FORBIDDEN");
  }
  if (data.assignments.length > 0 && !ctx.can("orders.assign")) return fail("FORBIDDEN");

  const supabase = await createSupabaseServerClient();
  const { data: id, error } = await supabase.rpc("create_work_order", {
    p: {
      kind: data.kind,
      client_id: data.clientId,
      site_id: data.siteId,
      priority: data.priority,
      reason: data.reason ?? null,
      scheduled_at: data.scheduledAt ?? null,
      fault_report_id: data.faultReportId ?? null,
      equipment_ids: data.equipmentIds,
      template_ids: data.templateByEquipment,
      assignments: data.assignments.map((a) => ({ user_id: a.userId, is_lead: a.isLead })),
    },
  });
  if (error || !id) return mapError(error ?? {});

  const { data: order } = await supabase
    .from("work_orders")
    .select("id, number")
    .eq("id", id)
    .single();
  if (!order) return fail("NOT_FOUND");
  revalidatePath("/orders");
  return ok({ id: order.id, number: order.number });
}

/** Cambia el estado de una orden; el trigger validate_transition decide si se permite. */
export async function transitionOrder(
  input: TransitionInput,
): Promise<Result<{ status: OrderStatus }>> {
  const ctx = await requireInternal();
  if (!ctx.org) return fail("NOT_FOUND");
  const parsed = transitionSchema.safeParse(input);
  if (!parsed.success) return validationFailed(parsed.error.issues);

  const supabase = await createSupabaseServerClient();
  const update: { status: OrderStatus; cancel_reason?: string } = { status: parsed.data.to };
  if (parsed.data.to === "cancelled") update.cancel_reason = parsed.data.cancelReason;
  const { data, error } = await supabase
    .from("work_orders")
    .update(update)
    .eq("id", parsed.data.orderId)
    .select("status");
  if (error) return mapError(error);
  const row = data?.[0];
  if (!row) return fail("NOT_FOUND");

  revalidatePath("/orders");
  revalidatePath(`/orders/${parsed.data.orderId}`);
  return ok({ status: row.status });
}
