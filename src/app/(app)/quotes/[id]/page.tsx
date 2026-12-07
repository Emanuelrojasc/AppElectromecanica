import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { QuoteItemsEditor } from "@/components/quotes/quote-items-editor";
import { QuoteTotals } from "@/components/quotes/quote-totals";
import { Badge } from "@/components/ui/badge";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { formatMoney } from "@/lib/money/tax";
import { quoteItemKindLabel, quoteStatusLabel } from "@/lib/quotes/labels";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { saveQuoteItems, sendQuote } from "@/server/quotes/actions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const copy = defineCopy({
  es: {
    back: "Volver a cotizaciones",
    eyebrow: "COTIZACIÓN",
    status: "Estado",
    client: "Cliente",
    order: "Orden",
    validUntil: "Vigente hasta",
    items: "Ítems",
    kind: "Tipo",
    description: "Descripción",
    quantity: "Cantidad",
    unitPrice: "Precio unitario",
    exempt: "Exento",
    lineTotal: "Importe",
    yes: "Sí",
    no: "No",
  },
  en: {
    back: "Back to quotes",
    eyebrow: "QUOTE",
    status: "Status",
    client: "Client",
    order: "Order",
    validUntil: "Valid until",
    items: "Items",
    kind: "Type",
    description: "Description",
    quantity: "Quantity",
    unitPrice: "Unit price",
    exempt: "Exempt",
    lineTotal: "Amount",
    yes: "Yes",
    no: "No",
  },
});

export default async function QuotePage({ params }: PageProps<"/quotes/[id]">) {
  const ctx = await requireInternal("quotes.create");
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createSupabaseServerClient();
  const orgId = ctx.org?.id ?? "";
  const { data: quote } = await supabase
    .from("quotes")
    .select(
      "id, number, description, status, currency, valid_until, subtotal, tax, total, work_order_id, clients(trade_name)",
    )
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!quote) notFound();

  const isDraft = quote.status === "draft";
  // quotes y work_orders se apuntan entre sí (work_order_id y quote_id): el número de la orden se lee aparte.
  const { data: linkedOrder } = quote.work_order_id
    ? await supabase
        .from("work_orders")
        .select("number")
        .eq("id", quote.work_order_id)
        .maybeSingle()
    : { data: null };
  const [{ data: items }, { data: org }, { data: parts }] = await Promise.all([
    supabase
      .from("quote_items")
      .select("id, kind, part_id, description, quantity, unit_price, is_tax_exempt")
      .eq("quote_id", id)
      .eq("is_active", true)
      .order("created_at"),
    supabase.from("organizations").select("tax_rate").eq("id", orgId).maybeSingle(),
    isDraft
      ? supabase
          .from("parts")
          .select("id, code, name, sale_price")
          .eq("organization_id", orgId)
          .eq("is_active", true)
          .order("code")
      : Promise.resolve({ data: [] }),
  ]);
  const taxRate = Number(org?.tax_rate ?? 13);
  const money = (value: number) => formatMoney(value, quote.currency, locale);
  const date = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const th = "px-4 py-3 font-semibold";

  return (
    <div className="flex max-w-4xl flex-col gap-8">
      <section className="flex flex-col gap-3">
        <Link href="/quotes" className="text-sm text-link hover:underline">
          {c.back}
        </Link>
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg tabular-nums lg:text-[2rem]">
          {quote.number}
        </h1>
        <p className="max-w-prose text-base text-fg-muted">{quote.description}</p>
        <div className="flex flex-wrap items-center gap-4 text-sm text-fg">
          <Badge
            variant="outline"
            aria-label={`${c.status}: ${quoteStatusLabel[quote.status][locale]}`}
          >
            {quoteStatusLabel[quote.status][locale]}
          </Badge>
          <span>
            {c.client}: {quote.clients?.trade_name}
          </span>
          {quote.work_order_id ? (
            <span>
              {c.order}:{" "}
              <Link
                href={`/orders/${quote.work_order_id}`}
                className="text-link tabular-nums hover:underline"
              >
                {linkedOrder?.number}
              </Link>
            </span>
          ) : null}
          <span className="tabular-nums">
            {c.validUntil}: {date.format(new Date(`${quote.valid_until}T00:00:00Z`))}
          </span>
        </div>
      </section>

      <section aria-labelledby="quote-items" className="flex flex-col gap-4">
        <h2 id="quote-items" className="text-lg font-bold text-fg">
          {c.items}
        </h2>
        {isDraft ? (
          <QuoteItemsEditor
            quoteId={quote.id}
            currency={quote.currency}
            taxRate={taxRate}
            initialItems={(items ?? []).map((item) => ({
              key: item.id,
              kind: item.kind as "labor" | "part" | "other",
              partId: item.part_id ?? "",
              description: item.description,
              quantity: String(item.quantity),
              unitPrice: String(item.unit_price),
              isTaxExempt: item.is_tax_exempt,
            }))}
            parts={(parts ?? []).map((part) => ({
              id: part.id,
              code: part.code,
              name: part.name,
              salePrice: Number(part.sale_price),
            }))}
            canSend={ctx.can("quotes.send")}
            saveQuoteItems={saveQuoteItems}
            sendQuote={sendQuote}
          />
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border border-border bg-surface">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-fg-muted">
                  <tr>
                    <th className={th}>{c.kind}</th>
                    <th className={th}>{c.description}</th>
                    <th className={`${th} text-right`}>{c.quantity}</th>
                    <th className={`${th} text-right`}>{c.unitPrice}</th>
                    <th className={th}>{c.exempt}</th>
                    <th className={`${th} text-right`}>{c.lineTotal}</th>
                  </tr>
                </thead>
                <tbody>
                  {(items ?? []).map((item) => (
                    <tr key={item.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 text-fg">
                        {quoteItemKindLabel[item.kind as "labor" | "part" | "other"][locale]}
                      </td>
                      <td className="px-4 py-3 text-fg">{item.description}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-fg">{item.quantity}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-fg">
                        {money(Number(item.unit_price))}
                      </td>
                      <td className="px-4 py-3 text-fg">{item.is_tax_exempt ? c.yes : c.no}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-fg">
                        {money(Number(item.quantity) * Number(item.unit_price))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <QuoteTotals
              totals={{
                subtotal: Number(quote.subtotal),
                tax: Number(quote.tax),
                total: Number(quote.total),
              }}
              currency={quote.currency}
              taxRate={taxRate}
            />
          </>
        )}
      </section>
    </div>
  );
}
