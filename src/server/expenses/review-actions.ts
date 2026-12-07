"use server";

import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { type ReviewInput, reviewSchema } from "@/lib/validation/expenses";

const copy = defineCopy({
  es: { ownExpense: "No puede aprobar un gasto propio." },
  en: { ownExpense: "You cannot approve your own expense." },
});

type ReviewFormInput = { expenseId: string; decision: string; reason?: string };

/**
 * Registra la revisión de un gasto. El trigger aplica la decisión, impide revisar lo propio (MM003) y exige ser
 * líder de la orden o admin con expenses.approve. Al rechazar, avisa en la app al autor (expense_returned).
 */
export async function reviewExpense(
  input: ReviewFormInput,
): Promise<Result<{ status: ReviewInput["decision"] }>> {
  await requireInternal("expenses.approve");
  const c = copy[resolveLocale(await getLocale())];
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) {
    const t = await getTranslations("errors");
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues)
      fields[issue.path.join(".") || "form"] ??= issue.message;
    return fail("VALIDATION_FAILED", t("VALIDATION_FAILED"), fields);
  }
  const { expenseId, decision, reason } = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data: expense } = await supabase
    .from("expenses")
    .select("id, organization_id, submitted_by, work_orders(number)")
    .eq("id", expenseId)
    .maybeSingle();
  if (!expense) return fail("NOT_FOUND");

  const { error } = await supabase.from("expense_reviews").insert({
    organization_id: expense.organization_id,
    expense_id: expense.id,
    decision,
    reason: reason ?? null,
  });
  if (error?.code === "MM003") return fail("CONFLICT", c.ownExpense);
  if (error) return toResultError(error);

  if (decision === "rejected") {
    // Revisión registrada (permiso y RLS verificados): el aviso lo inserta el servidor con el cliente admin.
    await createSupabaseAdminClient()
      .from("notifications")
      .insert({
        organization_id: expense.organization_id,
        user_id: expense.submitted_by,
        type: "expense_returned",
        reference_table: "expenses",
        reference_id: expense.id,
        channel: "in_app",
        payload: { expense_id: expense.id, number: expense.work_orders?.number ?? null, reason },
      });
  }
  revalidatePath("/expenses/review");
  revalidatePath("/tech/expenses");
  return ok({ status: decision });
}
