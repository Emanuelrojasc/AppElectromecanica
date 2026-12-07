import { defineCopy, type Locale } from "@/i18n/locale";
import { formatMoney } from "@/lib/money/tax";

const copy = defineCopy({
  es: {
    title: "Registros de facturación",
    empty: "Todavía no hay registros de facturación.",
  },
  en: {
    title: "Billing records",
    empty: "There are no billing records yet.",
  },
});

export type BillingRecordRow = {
  id: string;
  amount: number;
  currency: string;
  external_invoice_ref: string;
  billed_on: string;
  work_orders: { number: string } | null;
};

const card = "rounded-lg border border-border bg-surface p-4 text-sm";

/** Registros de facturación no fiscal de la organización: referencia externa, orden, fecha y monto. */
export function BillingRecords({
  locale,
  records,
}: {
  locale: Locale;
  records: BillingRecordRow[];
}) {
  const c = copy[locale];
  const date = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  return (
    <section aria-labelledby="records-title" className="flex flex-col gap-4">
      <h2 id="records-title" className="text-lg font-bold text-fg">
        {c.title}
      </h2>
      {records.length === 0 ? (
        <p className={`${card} text-fg-muted`}>{c.empty}</p>
      ) : (
        <ul aria-label={c.title} className="flex flex-col gap-2">
          {records.map((record) => (
            <li
              key={record.id}
              className={`flex flex-wrap items-center justify-between gap-3 ${card}`}
            >
              <span className="font-semibold text-fg">{record.external_invoice_ref}</span>
              <span className="tabular-nums text-fg-muted">{record.work_orders?.number}</span>
              <span className="tabular-nums text-fg-muted">
                {date.format(new Date(`${record.billed_on}T00:00:00Z`))}
              </span>
              <span className="tabular-nums text-fg">
                {formatMoney(Number(record.amount), record.currency, locale)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
