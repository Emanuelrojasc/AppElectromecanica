import { defineCopy } from "@/i18n/locale";
import { formatMoney } from "@/lib/money/tax";

const copy = defineCopy({
  es: {
    title: "Resumen de costos",
    partsPrice: "Precio de repuestos",
    partsCost: "Costo de repuestos",
    laborCost: "Costo de mano de obra",
    margin: "Margen",
    marginHint: "Precio de repuestos menos costos de repuestos y mano de obra.",
    negative: "Negativo",
  },
  en: {
    title: "Cost summary",
    partsPrice: "Parts price",
    partsCost: "Parts cost",
    laborCost: "Labor cost",
    margin: "Margin",
    marginHint: "Parts price minus parts and labor costs.",
    negative: "Negative",
  },
});

type CostSummaryProps = {
  locale: "es" | "en";
  currency: string;
  summary: { partsPrice: number; partsCost: number; laborCost: number };
};

/** Precio y costos de la orden con su margen (precio − costos). */
export function CostSummary({ locale, currency, summary }: CostSummaryProps) {
  const c = copy[locale];
  const money = (value: number) => formatMoney(value, currency, locale);
  const margin =
    Math.round((summary.partsPrice - summary.partsCost - summary.laborCost) * 100) / 100;
  const rows = [
    { label: c.partsPrice, value: summary.partsPrice },
    { label: c.partsCost, value: summary.partsCost },
    { label: c.laborCost, value: summary.laborCost },
  ];
  return (
    <section
      aria-labelledby="cost-summary"
      className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-6"
    >
      <h2 id="cost-summary" className="text-lg font-bold text-fg">
        {c.title}
      </h2>
      <dl className="flex flex-col gap-2">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-4">
            <dt className="text-fg-muted">{row.label}</dt>
            <dd className="tabular-nums text-fg">
              <output aria-label={row.label}>{money(row.value)}</output>
            </dd>
          </div>
        ))}
        <div className="flex items-center justify-between gap-4 border-t border-border pt-2">
          <dt className="font-bold text-fg">{c.margin}</dt>
          <dd className={`font-bold tabular-nums ${margin < 0 ? "text-destructive" : "text-fg"}`}>
            <output aria-label={c.margin}>{money(margin)}</output>
            {margin < 0 ? <span className="ml-2 text-sm">({c.negative})</span> : null}
          </dd>
        </div>
      </dl>
      <p className="text-sm text-fg-muted">{c.marginHint}</p>
    </section>
  );
}
