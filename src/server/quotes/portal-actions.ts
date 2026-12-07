"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireClient } from "@/lib/auth/guards";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const copy = defineCopy({
  es: {
    reason: "Indique el motivo del rechazo.",
    expired: "Esta cotización venció. Solicite una nueva.",
  },
  en: {
    reason: "Please state the reason for the rejection.",
    expired: "This quote has expired. Please request a new one.",
  },
});

const decisionSchema = z.object({
  quoteId: z.uuid(),
  decision: z.enum(["approved", "rejected"]),
  comment: z.string().trim().max(2000).default(""),
});

export type QuoteDecision = "approved" | "rejected";

/**
 * Decisión del usuario del cliente con quotes.approve sobre una cotización enviada. Rechazar exige comentario.
 * rpc decide_quote verifica cliente, permiso, estado y vigencia (MM012 → 404, MM009 → vencida) y, al aprobar, pasa la
 * orden enlazada a "Aprobada". Después avisa in_app a quien creó la cotización.
 */
export async function decideQuote(
  quoteId: string,
  decision: QuoteDecision,
  comment: string,
): Promise<Result<{ status: QuoteDecision }>> {
  await requireClient("quotes.approve");
  const c = copy[resolveLocale(await getLocale())];
  const parsed = decisionSchema.safeParse({ quoteId, decision, comment });
  if (!parsed.success) return fail("NOT_FOUND");
  if (parsed.data.decision === "rejected" && !parsed.data.comment) {
    return fail("VALIDATION_FAILED", c.reason, { comment: c.reason });
  }

  const supabase = await createSupabaseServerClient();
  const { data: status, error } = await supabase.rpc("decide_quote", {
    p_quote: parsed.data.quoteId,
    p_decision: parsed.data.decision,
    p_comment: parsed.data.comment,
  });
  if (error?.code === "MM009") return fail("PRECONDITION_FAILED", c.expired);
  if (error?.code === "MM012") return fail("NOT_FOUND");
  if (error || !status) return toResultError(error ?? {});

  // Decisión hecha con la sesión y verificada por la base: recién ahora el cliente admin.
  await notifyCreator(parsed.data.quoteId, parsed.data.decision);
  revalidatePath(`/portal/quotes/${parsed.data.quoteId}`);
  revalidatePath("/portal");
  revalidatePath("/quotes");
  revalidatePath(`/quotes/${parsed.data.quoteId}`);
  return ok({ status: parsed.data.decision });
}

/** Aviso in_app quote_decided para quien creó la cotización. */
async function notifyCreator(quoteId: string, decision: QuoteDecision): Promise<void> {
  const admin = createSupabaseAdminClient();
  const { data: quote } = await admin
    .from("quotes")
    .select("id, number, organization_id, created_by, work_order_id")
    .eq("id", quoteId)
    .maybeSingle();
  if (!quote?.created_by) return;
  await admin.from("notifications").insert({
    organization_id: quote.organization_id,
    user_id: quote.created_by,
    type: "quote_decided",
    reference_table: "quotes",
    reference_id: quote.id,
    channel: "in_app",
    payload: {
      quote_id: quote.id,
      number: quote.number,
      decision,
      work_order_id: quote.work_order_id,
    },
  });
}
