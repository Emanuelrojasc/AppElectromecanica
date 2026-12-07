import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { BillingRecords } from "@/components/billing/billing-records";
import { FormField } from "@/components/quotes/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { COST_CURRENCIES } from "@/lib/validation/costs";
import { costaRicaToday } from "@/lib/validation/expenses";
import { addBillingRecord } from "@/server/costs/actions";

const copy = defineCopy({
  es: {
    eyebrow: "COMERCIAL",
    title: "Facturación.",
    legend: "Registro no fiscal: la factura electrónica se emite fuera de MMI.",
    pendingTitle: "Órdenes aceptadas sin facturar",
    pendingEmpty: "No hay órdenes aceptadas pendientes de facturar.",
    order: "Orden",
    chooseOrder: "Elija la orden",
    amount: "Monto",
    currency: "Moneda",
    reference: "Referencia de factura externa",
    billedOn: "Fecha de facturación",
    add: "Registrar facturación",
    saved: "Facturación registrada.",
    failed: "No se pudo registrar la facturación. Revise los datos.",
    error: "No pudimos cargar la facturación.",
    retry: "Reintentar",
  },
  en: {
    eyebrow: "COMMERCIAL",
    title: "Billing.",
    legend: "Non-fiscal record: the electronic invoice is issued outside MMI.",
    pendingTitle: "Accepted orders not yet billed",
    pendingEmpty: "There are no accepted orders waiting to be billed.",
    order: "Order",
    chooseOrder: "Choose the order",
    amount: "Amount",
    currency: "Currency",
    reference: "External invoice reference",
    billedOn: "Billing date",
    add: "Record billing",
    saved: "Billing recorded.",
    failed: "The billing could not be recorded. Check the data.",
    error: "We could not load billing.",
    retry: "Retry",
  },
});

const PAGE = "/billing";
const text = (formData: FormData, name: string) => String(formData.get(name) ?? "");
const selectClass = "h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg";

/** Llama a addBillingRecord (paso 56) y vuelve con ?saved=1 o ?error=<código>&f.<campo>=<mensaje>. */
async function billingAction(formData: FormData) {
  "use server";
  const result = await addBillingRecord(
    text(formData, "orderId"),
    text(formData, "amount"),
    text(formData, "currency"),
    text(formData, "externalInvoiceRef"),
    text(formData, "billedOn"),
  );
  if (result.ok) redirect(`${PAGE}?saved=1`);
  const query = new URLSearchParams({ error: result.error.code });
  for (const [field, message] of Object.entries(result.error.fields ?? {}))
    query.set(`f.${field}`, message);
  redirect(`${PAGE}?${query.toString()}`);
}

export default async function BillingPage({ searchParams }: PageProps<"/billing">) {
  const ctx = await requireInternal("costs.view");
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const query = await searchParams;
  const param = (name: string) => [query[name]].flat()[0];
  const orgId = ctx.org?.id ?? "";

  const supabase = await createSupabaseServerClient();
  const [{ data: orders, error: ordersError }, { data: records, error: recordsError }] =
    await Promise.all([
      supabase
        .from("work_orders")
        .select("id, number, client_sites(clients(trade_name)), billing_records(id)")
        .eq("organization_id", orgId)
        .eq("status", "accepted")
        .order("number", { ascending: false })
        .limit(200),
      supabase
        .from("billing_records")
        .select("id, amount, currency, external_invoice_ref, billed_on, work_orders(number)")
        .eq("organization_id", orgId)
        .order("billed_on", { ascending: false })
        .limit(200),
    ]);
  const pending = (orders ?? []).filter((order) => order.billing_records.length === 0);
  const card = "rounded-lg border border-border bg-surface p-4 text-sm";
  const failed = param("error");

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{c.legend}</p>
        {param("saved") ? (
          <p role="status" className="text-sm text-success">
            {c.saved}
          </p>
        ) : null}
      </section>

      {ordersError || recordsError ? (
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
      ) : (
        <>
          <section aria-labelledby="pending-title" className="flex flex-col gap-4">
            <h2 id="pending-title" className="text-lg font-bold text-fg">
              {c.pendingTitle}
            </h2>
            {pending.length === 0 ? (
              <p className={`${card} text-fg-muted`}>{c.pendingEmpty}</p>
            ) : (
              <form
                action={billingAction}
                aria-label={c.add}
                className={`grid gap-4 md:grid-cols-2 ${card}`}
              >
                <div className="flex flex-col gap-2">
                  <Label htmlFor="billing-order">{c.order}</Label>
                  <select
                    id="billing-order"
                    name="orderId"
                    defaultValue=""
                    aria-invalid={param("f.orderId") ? true : undefined}
                    className={selectClass}
                  >
                    <option value="" disabled>
                      {c.chooseOrder}
                    </option>
                    {pending.map((order) => (
                      <option key={order.id} value={order.id}>
                        {order.number} · {order.client_sites?.clients?.trade_name}
                      </option>
                    ))}
                  </select>
                </div>
                <FormField
                  id="billing-amount"
                  name="amount"
                  label={c.amount}
                  inputMode="decimal"
                  className="tabular-nums"
                  error={param("f.amount")}
                />
                <div className="flex flex-col gap-2">
                  <Label htmlFor="billing-currency">{c.currency}</Label>
                  <select
                    id="billing-currency"
                    name="currency"
                    defaultValue="CRC"
                    className={selectClass}
                  >
                    {COST_CURRENCIES.map((currency) => (
                      <option key={currency} value={currency}>
                        {currency}
                      </option>
                    ))}
                  </select>
                </div>
                <FormField
                  id="billing-reference"
                  name="externalInvoiceRef"
                  label={c.reference}
                  maxLength={100}
                  error={param("f.externalInvoiceRef")}
                />
                <FormField
                  id="billing-date"
                  name="billedOn"
                  type="date"
                  label={c.billedOn}
                  defaultValue={costaRicaToday()}
                  error={param("f.billedOn")}
                />
                {failed ? (
                  <p role="alert" className="text-sm text-destructive md:col-span-2">
                    {c.failed}
                  </p>
                ) : null}
                <Button
                  type="submit"
                  className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
                >
                  {c.add}
                </Button>
              </form>
            )}
          </section>

          <BillingRecords locale={locale} records={records ?? []} />
        </>
      )}
    </div>
  );
}
