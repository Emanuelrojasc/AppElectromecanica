"use server";

import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireClient, requireInternal } from "@/lib/auth/guards";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  assignComplaintSchema,
  complaintSchema,
  complaintStatusSchema,
  QUALITY_MESSAGES,
  rateSchema,
} from "@/lib/validation/quality";

const copy = defineCopy({
  es: {
    alreadyRated: "Usted ya calificó esta orden.",
    notAccepted: "Solo puede calificar órdenes recibidas.",
  },
  en: {
    alreadyRated: "You have already rated this order.",
    notAccepted: "You can only rate received orders.",
  },
});

type Issue = { path: PropertyKey[]; message: string };

async function validationFailed<T>(issues: Issue[]): Promise<Result<T>> {
  const t = await getTranslations("errors");
  const fields: Record<string, string> = {};
  for (const issue of issues) fields[String(issue.path[0] ?? "form")] ??= issue.message;
  return fail("VALIDATION_FAILED", t("VALIDATION_FAILED"), fields);
}

/** Orden visible por RLS (para el cliente, solo las de su cliente); null si no existe o es ajena. */
async function visibleOrder(orderId: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("work_orders")
    .select("id, organization_id, client_id, status")
    .eq("id", orderId)
    .maybeSingle();
  return data;
}

/** El usuario del cliente califica una orden recibida (una vez; la calificación es inmutable). */
export async function rateService(
  orderId: string,
  score: number | string,
  comment?: string,
): Promise<Result<{ id: string }>> {
  await requireClient("ratings.create");
  const c = copy[resolveLocale(await getLocale())];
  const parsed = rateSchema.safeParse({ orderId, score, comment });
  if (!parsed.success) return validationFailed(parsed.error.issues);
  const order = await visibleOrder(parsed.data.orderId);
  if (!order) return fail("NOT_FOUND");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("service_ratings")
    .insert({
      organization_id: order.organization_id,
      work_order_id: order.id,
      score: parsed.data.score,
      comment: parsed.data.comment ?? null,
    })
    .select("id")
    .single();
  if (error?.code === "23505") return fail("CONFLICT", c.alreadyRated);
  if (error?.code === "MM002") return fail("PRECONDITION_FAILED", c.notAccepted);
  if (error || !data) return toResultError(error ?? {});
  revalidatePath(`/portal/orders/${order.id}/rate`);
  return ok({ id: data.id });
}

/** El usuario del cliente presenta un reclamo; la base fija folio, plazo, cliente y estado. */
export async function fileComplaint(
  orderId: string,
  category: string,
  description: string,
): Promise<Result<{ id: string; folio: string }>> {
  await requireClient("complaints.create");
  const parsed = complaintSchema.safeParse({ orderId, category, description });
  if (!parsed.success) return validationFailed(parsed.error.issues);
  const order = await visibleOrder(parsed.data.orderId);
  if (!order) return fail("NOT_FOUND");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("service_complaints")
    .insert({
      organization_id: order.organization_id,
      work_order_id: order.id,
      client_id: order.client_id,
      category: parsed.data.category,
      description: parsed.data.description,
      // El trigger prepare_complaint los reemplaza; se envían porque las columnas son obligatorias.
      folio: "",
      due_at: new Date().toISOString(),
    })
    .select("id, folio")
    .single();
  if (error || !data) return toResultError(error ?? {});
  revalidatePath("/complaints");
  return ok({ id: data.id, folio: data.folio });
}

/** Asigna el reclamo a un usuario interno de la organización. El trigger registra el evento y lo avisa. */
export async function assignComplaint(id: string, userId: string): Promise<Result<void>> {
  const ctx = await requireInternal("complaints.manage");
  const parsed = assignComplaintSchema.safeParse({ complaintId: id, userId });
  if (!parsed.success) {
    if (parsed.error.issues.some((issue) => issue.path[0] === "complaintId"))
      return fail("NOT_FOUND");
    return validationFailed(parsed.error.issues);
  }

  const supabase = await createSupabaseServerClient();
  // RLS de profiles: solo miembros de las organizaciones de quien llama.
  const { data: assignee } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", parsed.data.userId)
    .eq("user_type", "internal")
    .maybeSingle();
  if (!assignee)
    return validationFailed([{ path: ["userId"], message: QUALITY_MESSAGES.assignee }]);

  const { data, error } = await supabase
    .from("service_complaints")
    .update({ assigned_to: assignee.id })
    .eq("id", parsed.data.complaintId)
    .eq("organization_id", ctx.org?.id ?? "")
    .select("id");
  if (error) return toResultError(error);
  if (!data || data.length === 0) return fail("NOT_FOUND");
  revalidatePath(`/complaints/${parsed.data.complaintId}`);
  revalidatePath("/complaints");
  return ok();
}

/**
 * Cambia el estado del reclamo con una nota opcional. El trigger crea el evento del cambio; la nota se guarda en ese
 * evento. Sin cambio de estado, la nota queda como un evento propio.
 */
export async function changeComplaintStatus(
  id: string,
  status: string,
  note?: string,
): Promise<Result<void>> {
  const ctx = await requireInternal("complaints.manage");
  const parsed = complaintStatusSchema.safeParse({ complaintId: id, status, note });
  if (!parsed.success) {
    if (parsed.error.issues.some((issue) => issue.path[0] === "complaintId"))
      return fail("NOT_FOUND");
    return validationFailed(parsed.error.issues);
  }
  const { complaintId } = parsed.data;
  const orgId = ctx.org?.id ?? "";

  const supabase = await createSupabaseServerClient();
  const { data: current } = await supabase
    .from("service_complaints")
    .select("id, status")
    .eq("id", complaintId)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!current) return fail("NOT_FOUND");

  if (current.status !== parsed.data.status) {
    const { error } = await supabase
      .from("service_complaints")
      .update({ status: parsed.data.status })
      .eq("id", complaintId);
    if (error) return toResultError(error);
  }

  if (parsed.data.note) {
    const { data: event } = await supabase
      .from("complaint_events")
      .select("id")
      .eq("complaint_id", complaintId)
      .eq("actor_id", ctx.profile.id)
      .eq("to_status", parsed.data.status)
      .is("note", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { error } =
      event && current.status !== parsed.data.status
        ? await supabase
            .from("complaint_events")
            .update({ note: parsed.data.note })
            .eq("id", event.id)
        : await supabase.from("complaint_events").insert({
            organization_id: orgId,
            complaint_id: complaintId,
            note: parsed.data.note,
            from_status: current.status,
            to_status: parsed.data.status,
            actor_id: ctx.profile.id,
          });
    if (error) return toResultError(error);
  }
  revalidatePath(`/complaints/${complaintId}`);
  revalidatePath("/complaints");
  return ok();
}
