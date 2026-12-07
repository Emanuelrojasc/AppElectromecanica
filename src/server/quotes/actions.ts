"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { requireInternal } from "@/lib/auth/guards";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  type AuthorizeWorkInput,
  authorizeWorkSchema,
  type CreateQuoteInput,
  createQuoteSchema,
  fieldErrors,
  QUOTE_MESSAGES,
  type SaveQuoteItemsInput,
  saveQuoteItemsSchema,
} from "@/lib/validation/quotes";
import { notifyQuotePending } from "./notify";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function validationFailed(issues: { path: PropertyKey[]; message: string }[]) {
  const t = await getTranslations("errors");
  return fail<never>("VALIDATION_FAILED", t("VALIDATION_FAILED"), fieldErrors(issues));
}

function refresh(quoteId?: string) {
  revalidatePath("/quotes");
  if (quoteId) revalidatePath(`/quotes/${quoteId}`);
}

/**
 * Cotización en borrador (quotes.create). Con orden enlazada, el cliente sale de la orden (RLS: una orden invisible
 * es 404). El número COT-AAAA-NNNNNN, el estado y los totales los fija la base.
 */
export async function createQuote(input: CreateQuoteInput): Promise<Result<{ id: string }>> {
  const ctx = await requireInternal("quotes.create");
  if (!ctx.org) return fail("NOT_FOUND");
  const parsed = createQuoteSchema.safeParse(input);
  if (!parsed.success) return validationFailed(parsed.error.issues);
  const data = parsed.data;
  const supabase = await createSupabaseServerClient();

  let clientId = data.clientId;
  if (data.workOrderId) {
    const { data: order } = await supabase
      .from("work_orders")
      .select("client_id")
      .eq("id", data.workOrderId)
      .eq("organization_id", ctx.org.id)
      .maybeSingle();
    if (!order) return fail("NOT_FOUND");
    clientId = order.client_id;
  }

  const { data: quote, error } = await supabase
    .from("quotes")
    .insert({
      organization_id: ctx.org.id,
      // Lo reemplaza el trigger prepare_quote con COT-AAAA-NNNNNN.
      number: "",
      client_id: clientId,
      work_order_id: data.workOrderId ?? null,
      equipment_id: data.equipmentId ?? null,
      description: data.description,
      currency: data.currency,
      valid_until: data.validUntil,
    })
    .select("id")
    .single();
  if (error?.code === "23503") return fail("NOT_FOUND");
  if (error || !quote) return toResultError(error ?? {});
  refresh();
  return ok({ id: quote.id });
}

/** Reemplaza los ítems de una cotización en borrador (quotes.create); enviada → CONFLICT (MM010). */
export async function saveQuoteItems(
  input: SaveQuoteItemsInput,
): Promise<Result<{ subtotal: number; tax: number; total: number }>> {
  const ctx = await requireInternal("quotes.create");
  if (!ctx.org) return fail("NOT_FOUND");
  const orgId = ctx.org.id;
  const parsed = saveQuoteItemsSchema.safeParse(input);
  if (!parsed.success) return validationFailed(parsed.error.issues);
  const { quoteId, items } = parsed.data;
  const supabase = await createSupabaseServerClient();

  const { data: quote } = await supabase
    .from("quotes")
    .select("id, status")
    .eq("id", quoteId)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!quote) return fail("NOT_FOUND");
  if (quote.status !== "draft") return fail("CONFLICT");

  const removed = await supabase.from("quote_items").delete().eq("quote_id", quoteId);
  if (removed.error) return toResultError(removed.error);
  const { error } = await supabase.from("quote_items").insert(
    items.map((item) => ({
      organization_id: orgId,
      quote_id: quoteId,
      kind: item.kind,
      part_id: item.kind === "part" ? (item.partId ?? null) : null,
      description: item.description,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      is_tax_exempt: item.isTaxExempt,
    })),
  );
  if (error) return toResultError(error);

  const { data: totals, error: totalsError } = await supabase
    .from("quotes")
    .select("subtotal, tax, total")
    .eq("id", quoteId)
    .single();
  if (totalsError || !totals) return toResultError(totalsError ?? {});
  refresh(quoteId);
  return ok({
    subtotal: Number(totals.subtotal),
    tax: Number(totals.tax),
    total: Number(totals.total),
  });
}

/** Envía la cotización al cliente (quotes.send) y avisa a los usuarios del cliente con quotes.approve. */
export async function sendQuote(quoteId: string): Promise<Result<{ status: "sent" }>> {
  const ctx = await requireInternal("quotes.send");
  if (!ctx.org || !UUID.test(quoteId)) return fail("NOT_FOUND");
  const supabase = await createSupabaseServerClient();

  const { count } = await supabase
    .from("quote_items")
    .select("id", { count: "exact", head: true })
    .eq("quote_id", quoteId)
    .eq("is_active", true);
  if (!count) {
    return fail("VALIDATION_FAILED", QUOTE_MESSAGES.items, { items: QUOTE_MESSAGES.items });
  }

  const { data, error } = await supabase
    .from("quotes")
    .update({ status: "sent", sent_at: new Date().toISOString() })
    .eq("id", quoteId)
    .eq("organization_id", ctx.org.id)
    .eq("status", "draft")
    .select("id");
  if (error) return toResultError(error);
  if (!data || data.length === 0) return fail("NOT_FOUND");

  // Permiso verificado y envío hecho con la sesión: recién ahora el cliente admin.
  await notifyQuotePending(quoteId);
  refresh(quoteId);
  return ok({ status: "sent" });
}

/**
 * Autorización directa sin presupuesto (corrective.create) para una orden en "Esperando aprobación":
 * rpc authorize_work registra la autorización y pasa la orden a "Aprobada".
 */
export async function authorizeWork(
  orderId: string,
  data: AuthorizeWorkInput,
): Promise<Result<{ id: string }>> {
  const ctx = await requireInternal("corrective.create");
  if (!ctx.org || !UUID.test(orderId)) return fail("NOT_FOUND");
  const parsed = authorizeWorkSchema.safeParse(data);
  if (!parsed.success) return validationFailed(parsed.error.issues);
  const input = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data: order } = await supabase
    .from("work_orders")
    .select("id")
    .eq("id", orderId)
    .eq("organization_id", ctx.org.id)
    .maybeSingle();
  if (!order) return fail("NOT_FOUND");

  const { data: id, error } = await supabase.rpc("authorize_work", {
    p_order: orderId,
    p_actor: input.actor,
    p_authorized_at: input.authorizedAt,
    p_text: input.acceptedText,
    p_evidence: input.evidence ?? "",
    p_energized: input.energized,
    p_authorizer: input.qualifiedAuthorizer ?? "",
  });
  if (error?.code === "23514") {
    return fail("VALIDATION_FAILED", QUOTE_MESSAGES.qualifiedAuthorizer, {
      qualifiedAuthorizer: QUOTE_MESSAGES.qualifiedAuthorizer,
    });
  }
  if (error || !id) return toResultError(error ?? {});
  revalidatePath("/orders");
  revalidatePath(`/orders/${orderId}`);
  return ok({ id });
}
