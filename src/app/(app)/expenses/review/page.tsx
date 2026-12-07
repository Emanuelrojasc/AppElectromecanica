import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { formatMoney } from "@/lib/money/tax";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { reviewExpense } from "@/server/expenses/review-actions";

const copy = defineCopy({
  es: {
    eyebrow: "VIÁTICOS",
    title: "Revisión de viáticos.",
    lead: "Gastos enviados o corregidos por su equipo. Apruebe o rechace con un motivo.",
    technician: "Técnico",
    vendor: "Comercio",
    notes: "Notas",
    receipt: "Ver comprobante",
    noReceipt: "Sin comprobante",
    reason: "Motivo del rechazo",
    approve: "Aprobar",
    reject: "Rechazar",
    submitted: "Enviado",
    corrected: "Corregido",
    approved: "Gasto aprobado.",
    rejected: "Gasto rechazado. Se avisó al técnico.",
    empty: "No hay gastos pendientes de revisión.",
    error: "No pudimos cargar los gastos.",
    retry: "Reintentar",
  },
  en: {
    eyebrow: "EXPENSES",
    title: "Expense review.",
    lead: "Expenses submitted or corrected by your team. Approve them or reject them with a reason.",
    technician: "Technician",
    vendor: "Vendor",
    notes: "Notes",
    receipt: "View receipt",
    noReceipt: "No receipt",
    reason: "Rejection reason",
    approve: "Approve",
    reject: "Reject",
    submitted: "Submitted",
    corrected: "Corrected",
    approved: "Expense approved.",
    rejected: "Expense rejected. The technician was notified.",
    empty: "There are no expenses waiting for review.",
    error: "We could not load the expenses.",
    retry: "Retry",
  },
});

const PAGE = "/expenses/review";
const SIGNED_URL_SECONDS = 300;

/** Llama a reviewExpense y vuelve con ?done=<decisión> o ?error=<código>&id=<gasto>&msg=<mensaje>. */
async function reviewAction(expenseId: string, formData: FormData) {
  "use server";
  const decision = String(formData.get("decision") ?? "");
  const result = await reviewExpense({
    expenseId,
    decision,
    reason: String(formData.get("reason") ?? ""),
  });
  if (result.ok) redirect(`${PAGE}?done=${result.data.status}`);
  const message = result.error.fields?.reason ?? result.error.message;
  redirect(
    `${PAGE}?${new URLSearchParams({ error: result.error.code, id: expenseId, msg: message })}`,
  );
}

export default async function ExpenseReviewPage({ searchParams }: PageProps<"/expenses/review">) {
  const ctx = await requireInternal("expenses.approve");
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const query = await searchParams;
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const done = one(query.done);
  const errorId = one(query.id);
  const errorMessage = one(query.msg);

  const supabase = await createSupabaseServerClient();
  const { data: expenses, error } = await supabase
    .from("expenses")
    .select(
      "id, spent_on, amount, currency, vendor, notes, status, work_orders(number), expense_categories(name), profiles!expenses_submitted_by_fkey(full_name), expense_receipts(storage_path)",
    )
    .eq("organization_id", ctx.org?.id ?? "")
    .in("status", ["submitted", "corrected"])
    .order("spent_on")
    .limit(200);

  const paths = (expenses ?? []).flatMap((e) => e.expense_receipts.map((r) => r.storage_path));
  const { data: signed } = paths.length
    ? await supabase.storage.from("expense-receipts").createSignedUrls(paths, SIGNED_URL_SECONDS)
    : { data: [] };
  const urlByPath = new Map((signed ?? []).map((item) => [item.path, item.signedUrl]));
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
        {done === "approved" || done === "rejected" ? (
          <p role="status" className="text-sm text-success">
            {c[done]}
          </p>
        ) : null}
      </section>

      {error ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-6">
          <p role="alert" className="text-sm text-destructive">
            {c.error}
          </p>
          <Link
            href={PAGE}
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
        <ul aria-label={c.title} className="flex flex-col gap-4">
          {expenses.map((expense) => {
            const receiptUrl = urlByPath.get(expense.expense_receipts[0]?.storage_path ?? "");
            const fieldId = `reason-${expense.id}`;
            const failed = errorId === expense.id ? errorMessage : undefined;
            return (
              <li
                key={expense.id}
                className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-fg">
                    <span className="tabular-nums">{expense.work_orders?.number}</span> ·{" "}
                    {expense.expense_categories?.name}
                  </p>
                  <Badge variant="outline">
                    {c[expense.status === "corrected" ? "corrected" : "submitted"]}
                  </Badge>
                </div>
                <p className="text-sm text-fg-muted">
                  {c.technician}: <span className="text-fg">{expense.profiles?.full_name}</span> ·{" "}
                  {date.format(new Date(`${expense.spent_on}T00:00:00Z`))} ·{" "}
                  <span className="tabular-nums text-fg">
                    {formatMoney(Number(expense.amount), expense.currency, locale)}
                  </span>
                  {expense.vendor ? ` · ${c.vendor}: ${expense.vendor}` : ""}
                </p>
                {expense.notes ? (
                  <p className="text-sm text-fg">
                    {c.notes}: {expense.notes}
                  </p>
                ) : null}
                {receiptUrl ? (
                  <a
                    href={receiptUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 w-fit items-center text-sm font-semibold text-link"
                  >
                    {c.receipt}
                  </a>
                ) : (
                  <p className="text-sm text-fg-muted">{c.noReceipt}</p>
                )}
                <form action={reviewAction.bind(null, expense.id)} className="flex flex-col gap-3">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor={fieldId}>{c.reason}</Label>
                    <textarea
                      id={fieldId}
                      name="reason"
                      rows={2}
                      maxLength={1000}
                      aria-invalid={failed ? true : undefined}
                      aria-describedby={failed ? `${fieldId}-error` : undefined}
                      className="rounded-lg border border-border bg-surface p-3 text-sm text-fg"
                    />
                    {failed ? (
                      <p id={`${fieldId}-error`} role="alert" className="text-sm text-destructive">
                        {failed}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Button
                      type="submit"
                      name="decision"
                      value="approved"
                      className="h-11 bg-cta px-6 text-cta-foreground hover:bg-cta/90"
                    >
                      {c.approve}
                    </Button>
                    <Button
                      type="submit"
                      name="decision"
                      value="rejected"
                      variant="outline"
                      className="h-11 px-6"
                    >
                      {c.reject}
                    </Button>
                  </div>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
