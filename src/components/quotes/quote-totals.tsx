"use client";

import { useLocale } from "next-intl";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { formatMoney } from "@/lib/money/tax";

const copy = defineCopy({
  es: {
    totals: "Totales",
    subtotal: "Subtotal",
    tax: (rate: string) => `IVA (${rate} %)`,
    total: "Total",
  },
  en: {
    totals: "Totals",
    subtotal: "Subtotal",
    tax: (rate: string) => `VAT (${rate}%)`,
    total: "Total",
  },
});

type QuoteTotalsProps = {
  totals: { subtotal: number; tax: number; total: number };
  currency: string;
  taxRate: number;
};

/** Subtotal, IVA y total de la cotización; cada monto es un <output> con su nombre accesible. */
export function QuoteTotals({ totals, currency, taxRate }: QuoteTotalsProps) {
  const locale = resolveLocale(useLocale());
  const c = copy[locale];
  const rate = new Intl.NumberFormat(locale === "en" ? "en-US" : "es-CR", {
    maximumFractionDigits: 2,
  }).format(taxRate);
  const rows = [
    { label: c.subtotal, value: totals.subtotal, strong: false },
    { label: c.tax(rate), value: totals.tax, strong: false },
    { label: c.total, value: totals.total, strong: true },
  ];
  return (
    <dl
      aria-label={c.totals}
      className="ml-auto flex w-full max-w-sm flex-col gap-2 rounded-lg border border-border p-4"
    >
      {rows.map((row) => (
        <div key={row.label} className="flex items-center justify-between gap-4">
          <dt className={row.strong ? "font-bold text-fg" : "text-fg-muted"}>{row.label}</dt>
          <dd className={`tabular-nums ${row.strong ? "font-bold text-fg" : "text-fg"}`}>
            <output aria-label={row.label}>{formatMoney(row.value, currency, locale)}</output>
          </dd>
        </div>
      ))}
    </dl>
  );
}
