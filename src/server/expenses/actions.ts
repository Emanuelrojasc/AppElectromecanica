"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { requireInternal } from "@/lib/auth/guards";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { receiptPath } from "@/lib/storage/paths";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  type AttachReceiptInput,
  attachReceiptSchema,
  type ExpenseFormValues,
  expenseIdSchema,
  expenseSchema,
  updateRejectedExpenseSchema,
} from "@/lib/validation/expenses";

const PAGE = "/tech/expenses";
const BUCKET = "expense-receipts";

type Issue = { path: PropertyKey[]; message: string };

async function validationFailed(issues: Issue[]) {
  const t = await getTranslations("errors");
  const fields: Record<string, string> = {};
  for (const issue of issues) fields[issue.path.map(String).join(".") || "form"] ??= issue.message;
  return fail<never>("VALIDATION_FAILED", t("VALIDATION_FAILED"), fields);
}

/** Gasto propio visible por RLS; null si no existe, es de otro usuario o de otra organización. */
async function ownExpense(expenseId: string, userId: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("expenses")
    .select("id, organization_id, work_order_id, status")
    .eq("id", expenseId)
    .eq("submitted_by", userId)
    .maybeSingle();
  return data;
}

/**
 * Registra un gasto enviado a revisión. Si el mismo usuario ya envió ese `clientRequestId` (reintento sin
 * conexión), devuelve el gasto existente: el 23505 nunca llega al usuario.
 */
export async function submitExpense(
  input: ExpenseFormValues,
): Promise<Result<{ id: string; workOrderId: string }>> {
  const ctx = await requireInternal("expenses.create");
  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success) return validationFailed(parsed.error.issues);
  const value = parsed.data;
  const userId = ctx.profile.id;

  const supabase = await createSupabaseServerClient();
  const { data: order } = await supabase
    .from("work_orders")
    .select("id, organization_id")
    .eq("id", value.workOrderId)
    .maybeSingle();
  if (!order) return fail("NOT_FOUND");

  const { data, error } = await supabase
    .from("expenses")
    .insert({
      organization_id: order.organization_id,
      work_order_id: order.id,
      category_id: value.categoryId,
      spent_on: value.spentOn,
      vendor: value.vendor ?? null,
      amount: value.amount,
      currency: value.currency,
      notes: value.notes ?? null,
      reimbursable: value.reimbursable,
      billable: value.billable,
      status: "submitted",
      submitted_by: userId,
      client_request_id: value.clientRequestId,
    })
    .select("id, work_order_id")
    .single();

  if (error?.code === "23505") {
    const { data: existing } = await supabase
      .from("expenses")
      .select("id, work_order_id")
      .eq("submitted_by", userId)
      .eq("client_request_id", value.clientRequestId)
      .maybeSingle();
    if (existing) return ok({ id: existing.id, workOrderId: existing.work_order_id });
  }
  if (error || !data) return toResultError(error ?? {});
  revalidatePath(PAGE);
  return ok({ id: data.id, workOrderId: data.work_order_id });
}

/** URL firmada (cliente admin, tras verificar que el gasto es propio) para subir el comprobante. */
export async function requestReceiptUpload(input: {
  expenseId: string;
}): Promise<Result<{ path: string; token: string }>> {
  const ctx = await requireInternal("expenses.create");
  const parsed = expenseIdSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");
  const expense = await ownExpense(parsed.data.expenseId, ctx.profile.id);
  if (!expense) return fail("NOT_FOUND");
  if (expense.status === "approved") return fail("PRECONDITION_FAILED");

  const path = receiptPath(expense.organization_id, expense.work_order_id, randomUUID(), "jpg");
  const { data, error } = await createSupabaseAdminClient()
    .storage.from(BUCKET)
    .createSignedUploadUrl(path);
  if (error || !data) return fail("INTERNAL");
  return ok({ path: data.path, token: data.token });
}

/** Registra el comprobante ya subido. Solo rutas de la carpeta de la orden del gasto. */
export async function attachReceipt(input: AttachReceiptInput): Promise<Result<{ id: string }>> {
  const ctx = await requireInternal("expenses.create");
  const parsed = attachReceiptSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");
  const { expenseId, path } = parsed.data;
  const expense = await ownExpense(expenseId, ctx.profile.id);
  if (!expense) return fail("NOT_FOUND");

  const prefix = `${expense.organization_id}/${expense.work_order_id}/`;
  const file = path.slice(prefix.length);
  if (!path.startsWith(prefix) || file.length === 0 || file.includes("/")) {
    return fail("VALIDATION_FAILED");
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("expense_receipts")
    .insert({
      organization_id: expense.organization_id,
      expense_id: expense.id,
      storage_path: path,
    })
    .select("id")
    .single();
  if (error || !data) {
    // Gasto propio verificado: se borra el archivo huérfano del comprobante rechazado.
    await createSupabaseAdminClient().storage.from(BUCKET).remove([path]);
    return toResultError(error ?? {});
  }
  revalidatePath(PAGE);
  return ok({ id: data.id });
}

/** El autor corrige un gasto rechazado; el trigger lo pasa a 'corrected' para una nueva revisión. */
export async function updateRejectedExpense(
  input: Omit<ExpenseFormValues, "workOrderId" | "clientRequestId"> & { expenseId: string },
): Promise<Result<{ id: string }>> {
  const ctx = await requireInternal("expenses.create");
  const parsed = updateRejectedExpenseSchema.safeParse(input);
  if (!parsed.success) return validationFailed(parsed.error.issues);
  const value = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("expenses")
    .update({
      category_id: value.categoryId,
      spent_on: value.spentOn,
      vendor: value.vendor ?? null,
      amount: value.amount,
      currency: value.currency,
      notes: value.notes ?? null,
      reimbursable: value.reimbursable,
      billable: value.billable,
    })
    .eq("id", value.expenseId)
    .eq("submitted_by", ctx.profile.id)
    .eq("status", "rejected")
    .select("id")
    .maybeSingle();
  if (error) return toResultError(error);
  if (!data) return fail("NOT_FOUND");
  revalidatePath(PAGE);
  return ok({ id: data.id });
}
