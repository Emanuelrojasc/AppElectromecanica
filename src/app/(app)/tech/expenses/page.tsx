import Link from "next/link";
import { getLocale } from "next-intl/server";
import { ExpenseForm } from "@/components/expenses/expense-form";
import { Badge } from "@/components/ui/badge";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { formatMoney } from "@/lib/money/tax";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ExpenseFormValues, ExpenseStatus } from "@/lib/validation/expenses";
import {
  attachReceipt,
  requestReceiptUpload,
  submitExpense,
  updateRejectedExpense,
} from "@/server/expenses/actions";

const copy = defineCopy({
  es: {
    eyebrow: "CAMPO",
    title: "Mis viáticos.",
    lead: "Registre los gastos de sus órdenes con la foto del comprobante. Su líder los revisa.",
    listTitle: "Gastos registrados",
    order: "Orden",
    category: "Categoría",
    date: "Fecha",
    amount: "Monto",
    status: "Estado",
    reason: "Motivo",
    correct: "Corregir",
    receipt: "Con comprobante",
    noOrders: "No tiene órdenes asignadas donde registrar gastos.",
    empty: "Todavía no ha registrado gastos.",
    error: "No pudimos cargar sus gastos.",
    retry: "Reintentar",
  },
  en: {
    eyebrow: "FIELD",
    title: "My expenses.",
    lead: "Record the expenses of your orders with a photo of the receipt. Your lead reviews them.",
    listTitle: "Recorded expenses",
    order: "Order",
    category: "Category",
    date: "Date",
    amount: "Amount",
    status: "Status",
    reason: "Reason",
    correct: "Correct",
    receipt: "With receipt",
    noOrders: "You have no assigned orders to record expenses on.",
    empty: "You have not recorded any expenses yet.",
    error: "We could not load your expenses.",
    retry: "Retry",
  },
});

const statusLabel: Record<ExpenseStatus, { es: string; en: string }> = {
  draft: { es: "Borrador", en: "Draft" },
  submitted: { es: "Enviado", en: "Submitted" },
  approved: { es: "Aprobado", en: "Approved" },
  rejected: { es: "Rechazado", en: "Rejected" },
  corrected: { es: "Corregido", en: "Corrected" },
};

export default async function TechExpensesPage({ searchParams }: PageProps<"/tech/expenses">) {
  const ctx = await requireInternal("expenses.create");
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const { edit } = await searchParams;
  const supabase = await createSupabaseServerClient();
  const orgId = ctx.org?.id ?? "";

  const [{ data: expenses, error }, { data: assignments }, { data: categories }] =
    await Promise.all([
      supabase
        .from("expenses")
        .select(
          "id, work_order_id, category_id, spent_on, vendor, amount, currency, notes, reimbursable, billable, status, client_request_id, work_orders(number), expense_categories(name), expense_reviews(decision, reason, reviewed_at), expense_receipts(id)",
        )
        .eq("submitted_by", ctx.profile.id)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("work_order_assignments")
        .select("work_orders!inner(id, number, status)")
        .eq("user_id", ctx.profile.id)
        .eq("is_active", true)
        .neq("work_orders.status", "cancelled"),
      supabase
        .from("expense_categories")
        .select("id, name")
        .eq("organization_id", orgId)
        .eq("is_active", true)
        .order("name"),
    ]);

  const orders = (assignments ?? []).map((a) => ({
    id: a.work_orders.id,
    label: a.work_orders.number,
  }));
  const categoryOptions = (categories ?? []).map((cat) => ({ id: cat.id, label: cat.name }));
  const editing = expenses?.find((e) => e.id === edit && e.status === "rejected");
  const editingValues: ExpenseFormValues | undefined = editing && {
    workOrderId: editing.work_order_id,
    categoryId: editing.category_id,
    spentOn: editing.spent_on,
    vendor: editing.vendor ?? "",
    amount: String(editing.amount),
    currency: editing.currency as ExpenseFormValues["currency"],
    notes: editing.notes ?? "",
    reimbursable: editing.reimbursable,
    billable: editing.billable,
    clientRequestId: editing.client_request_id,
  };
  // Las órdenes ya cerradas no aparecen en la lista de asignadas; al corregir se muestra la del gasto.
  const formOrders =
    editing && !orders.some((o) => o.id === editing.work_order_id)
      ? [...orders, { id: editing.work_order_id, label: editing.work_orders?.number ?? "" }]
      : orders;
  const lastRejection = (
    reviews: { decision: string; reason: string | null; reviewed_at: string }[],
  ) =>
    reviews
      .filter((r) => r.decision === "rejected")
      .sort((a, b) => b.reviewed_at.localeCompare(a.reviewed_at))[0]?.reason;
  const date = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
      </section>

      {formOrders.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
          {c.noOrders}
        </p>
      ) : (
        <ExpenseForm
          key={editing?.id ?? "new"}
          orders={formOrders}
          categories={categoryOptions}
          editing={
            editing && editingValues ? { expenseId: editing.id, values: editingValues } : undefined
          }
          submitExpense={submitExpense}
          updateRejectedExpense={updateRejectedExpense}
          requestReceiptUpload={requestReceiptUpload}
          attachReceipt={attachReceipt}
        />
      )}

      <section aria-labelledby="expenses-list" className="flex flex-col gap-4">
        <h2 id="expenses-list" className="text-lg font-bold text-fg">
          {c.listTitle}
        </h2>
        {error ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-6">
            <p role="alert" className="text-sm text-destructive">
              {c.error}
            </p>
            <Link
              href="/tech/expenses"
              className="inline-flex min-h-11 items-center text-sm font-semibold text-link"
            >
              {c.retry}
            </Link>
          </div>
        ) : !expenses || expenses.length === 0 ? (
          <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
            {c.empty}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {expenses.map((expense) => {
              const reason =
                expense.status === "rejected" ? lastRejection(expense.expense_reviews) : null;
              return (
                <li
                  key={expense.id}
                  className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-fg">
                      <span className="tabular-nums">{expense.work_orders?.number}</span> ·{" "}
                      {expense.expense_categories?.name}
                    </p>
                    <Badge variant={expense.status === "rejected" ? "destructive" : "outline"}>
                      {statusLabel[expense.status][locale]}
                    </Badge>
                  </div>
                  <p className="text-sm text-fg-muted">
                    <span className="sr-only">{c.date}: </span>
                    {date.format(new Date(`${expense.spent_on}T00:00:00Z`))} ·{" "}
                    <span className="sr-only">{c.amount}: </span>
                    <span className="tabular-nums text-fg">
                      {formatMoney(Number(expense.amount), expense.currency, locale)}
                    </span>
                    {expense.vendor ? ` · ${expense.vendor}` : ""}
                    {expense.expense_receipts.length > 0 ? ` · ${c.receipt}` : ""}
                  </p>
                  {reason ? (
                    <p className="text-sm text-destructive">
                      {c.reason}: {reason}
                    </p>
                  ) : null}
                  {expense.status === "rejected" ? (
                    <Link
                      href={`/tech/expenses?edit=${expense.id}`}
                      className="inline-flex min-h-11 w-fit items-center text-sm font-semibold text-link"
                    >
                      {c.correct}
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
