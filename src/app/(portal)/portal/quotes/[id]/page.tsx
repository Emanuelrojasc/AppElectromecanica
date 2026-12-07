import { DownloadIcon } from "lucide-react";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { QuoteDecision } from "@/components/quotes/quote-decision";
import { QuoteTotals } from "@/components/quotes/quote-totals";
import { Badge } from "@/components/ui/badge";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireClient } from "@/lib/auth/guards";
import { formatMoney } from "@/lib/money/tax";
import { quoteStatusLabel } from "@/lib/quotes/labels";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { decideQuote } from "@/server/quotes/portal-actions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const copy = defineCopy({
  es: {
    eyebrow: "COTIZACIÓN",
    status: "Estado",
    validUntil: "Vigente hasta",
    download: "Descargar PDF",
    items: "Detalle",
    description: "Descripción",
    quantity: "Cantidad",
    unitPrice: "Precio unitario",
    amount: "Importe",
    exempt: "Exento de IVA",
    decided: {
      approved: "Usted aprobó esta cotización.",
      rejected: "Usted rechazó esta cotización.",
    },
    comment: "Comentario",
    notice:
      "Documento no fiscal. La factura electrónica se emite por el sistema de facturación de la empresa.",
  },
  en: {
    eyebrow: "QUOTE",
    status: "Status",
    validUntil: "Valid until",
    download: "Download PDF",
    items: "Details",
    description: "Description",
    quantity: "Quantity",
    unitPrice: "Unit price",
    amount: "Amount",
    exempt: "Tax exempt",
    decided: { approved: "You approved this quote.", rejected: "You rejected this quote." },
    comment: "Comment",
    notice:
      "Non-fiscal document. The electronic invoice is issued by the company's invoicing system.",
  },
});

// Cotización en el portal: usuario del cliente con portal.quotes (si no, 404) y cotización enviada de su cliente
// (RLS: borradores y cotizaciones de otro cliente son invisibles → 404). Aprobar o rechazar solo con quotes.approve.
export default async function PortalQuotePage({ params }: PageProps<"/portal/quotes/[id]">) {
  const ctx = await requireClient("portal.quotes");
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createSupabaseServerClient();
  const { data: quote } = await supabase
    .from("quotes")
    .select(
      "id, number, description, status, currency, valid_until, subtotal, tax, total, organization_id",
    )
    .eq("id", id)
    .maybeSingle();
  if (!quote) notFound();

  const [{ data: items }, { data: org }, { data: approval }] = await Promise.all([
    supabase
      .from("quote_items")
      .select("id, description, quantity, unit_price, is_tax_exempt")
      .eq("quote_id", id)
      .eq("is_active", true)
      .order("created_at"),
    supabase.from("organizations").select("tax_rate").eq("id", quote.organization_id).maybeSingle(),
    supabase
      .from("quote_approvals")
      .select("decision, comment")
      .eq("quote_id", id)
      .order("decided_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const money = (value: number) => formatMoney(value, quote.currency, locale);
  const date = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    dateStyle: "long",
    timeZone: "UTC",
  });
  const canDecide = quote.status === "sent" && ctx.can("quotes.approve");
  const statusText = quoteStatusLabel[quote.status][locale];
  const th = "px-4 py-3 font-semibold";

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted uppercase">
          {c.eyebrow}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tabular-nums tracking-[-0.025em] text-fg">
            {quote.number}
          </h1>
          <Badge variant="outline" aria-label={`${c.status}: ${statusText}`}>
            {statusText}
          </Badge>
        </div>
        <p className="max-w-prose text-base text-fg-muted">{quote.description}</p>
        <p className="text-sm tabular-nums text-fg">
          {c.validUntil}: {date.format(new Date(`${quote.valid_until}T00:00:00Z`))}
        </p>
        <a
          href={`/api/v1/quotes/${quote.id}/pdf`}
          className="inline-flex h-11 w-fit items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold text-link"
        >
          <DownloadIcon aria-hidden="true" className="size-4" />
          {c.download}
        </a>
      </header>

      <section aria-labelledby="portal-quote-items" className="flex flex-col gap-4">
        <h2 id="portal-quote-items" className="text-lg font-bold text-fg">
          {c.items}
        </h2>
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-fg-muted">
              <tr>
                <th className={th}>{c.description}</th>
                <th className={`${th} text-right`}>{c.quantity}</th>
                <th className={`${th} text-right`}>{c.unitPrice}</th>
                <th className={`${th} text-right`}>{c.amount}</th>
              </tr>
            </thead>
            <tbody>
              {(items ?? []).map((item) => (
                <tr key={item.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 text-fg">
                    {item.description}
                    {item.is_tax_exempt ? (
                      <span className="text-fg-muted"> · {c.exempt}</span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-fg">{item.quantity}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-fg">
                    {money(Number(item.unit_price))}
                  </td>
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
          taxRate={Number(org?.tax_rate ?? 13)}
        />
        <p className="text-xs text-fg-muted">{c.notice}</p>
      </section>

      {canDecide ? <QuoteDecision quoteId={quote.id} decideQuote={decideQuote} /> : null}
      {approval ? (
        <section className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4 sm:p-6">
          <p role="status" className="text-sm font-semibold text-fg">
            {c.decided[approval.decision as "approved" | "rejected"]}
          </p>
          {approval.comment ? (
            <p className="text-sm text-fg-muted">
              {c.comment}: {approval.comment}
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
