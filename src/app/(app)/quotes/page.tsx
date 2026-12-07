import Link from "next/link";
import { getLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { formatMoney } from "@/lib/money/tax";
import { quoteStatusLabel } from "@/lib/quotes/labels";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const copy = defineCopy({
  es: {
    eyebrow: "COMERCIAL",
    title: "Cotizaciones.",
    lead: "Prepare cotizaciones, envíelas al cliente y siga su aprobación.",
    newQuote: "Nueva cotización",
    number: "Número",
    client: "Cliente",
    description: "Descripción",
    total: "Total",
    status: "Estado",
    validUntil: "Vigente hasta",
    empty: "Todavía no hay cotizaciones.",
    error: "No se pudieron cargar las cotizaciones.",
    retry: "Reintentar",
  },
  en: {
    eyebrow: "COMMERCIAL",
    title: "Quotes.",
    lead: "Prepare quotes, send them to the client and track their approval.",
    newQuote: "New quote",
    number: "Number",
    client: "Client",
    description: "Description",
    total: "Total",
    status: "Status",
    validUntil: "Valid until",
    empty: "There are no quotes yet.",
    error: "The quotes could not be loaded.",
    retry: "Retry",
  },
});

export default async function QuotesPage() {
  const ctx = await requireInternal("quotes.create");
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const supabase = await createSupabaseServerClient();
  const { data: quotes, error } = await supabase
    .from("quotes")
    .select("id, number, description, total, currency, status, valid_until, clients(trade_name)")
    .eq("organization_id", ctx.org?.id ?? "")
    .order("created_at", { ascending: false })
    .limit(200);
  const date = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const th = "px-4 py-3 font-semibold";

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
        <Link
          href="/quotes/new"
          className="inline-flex h-11 w-fit items-center rounded-lg bg-cta px-6 text-sm font-semibold text-cta-foreground"
        >
          {c.newQuote}
        </Link>
      </section>

      {error ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-6">
          <p role="alert" className="text-sm text-destructive">
            {c.error}
          </p>
          <Link href="/quotes" className="text-sm font-semibold text-link">
            {c.retry}
          </Link>
        </div>
      ) : !quotes || quotes.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
          {c.empty}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-fg-muted">
              <tr>
                <th className={th}>{c.number}</th>
                <th className={th}>{c.client}</th>
                <th className={th}>{c.description}</th>
                <th className={`${th} text-right`}>{c.total}</th>
                <th className={th}>{c.status}</th>
                <th className={th}>{c.validUntil}</th>
              </tr>
            </thead>
            <tbody>
              {quotes.map((quote) => (
                <tr key={quote.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium tabular-nums">
                    <Link href={`/quotes/${quote.id}`} className="text-link hover:underline">
                      {quote.number}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-fg">{quote.clients?.trade_name}</td>
                  <td className="max-w-xs truncate px-4 py-3 text-fg">{quote.description}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-fg">
                    {formatMoney(Number(quote.total), quote.currency, locale)}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant="outline">{quoteStatusLabel[quote.status][locale]}</Badge>
                  </td>
                  <td className="px-4 py-3 tabular-nums text-fg">
                    {date.format(new Date(`${quote.valid_until}T00:00:00Z`))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
