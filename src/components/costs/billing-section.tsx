import { FormField } from "@/components/quotes/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { defineCopy } from "@/i18n/locale";
import { formatMoney } from "@/lib/money/tax";
import { COST_CURRENCIES } from "@/lib/validation/costs";

const copy = defineCopy({
  es: {
    title: "Facturación",
    lead: "Registro no fiscal. La factura electrónica se emite fuera de MMI; aquí solo se anota su referencia.",
    empty: "Todavía no hay facturación registrada.",
    amount: "Monto",
    currency: "Moneda",
    reference: "Referencia de factura externa",
    billedOn: "Fecha de facturación",
    add: "Registrar facturación",
  },
  en: {
    title: "Billing",
    lead: "Non-fiscal record. The electronic invoice is issued outside MMI; only its reference is recorded here.",
    empty: "No billing has been recorded yet.",
    amount: "Amount",
    currency: "Currency",
    reference: "External invoice reference",
    billedOn: "Billing date",
    add: "Record billing",
  },
});

export type BillingRow = {
  id: string;
  amount: number;
  currency: string;
  reference: string;
  billedOn: string;
};

type BillingSectionProps = {
  locale: "es" | "en";
  rows: BillingRow[];
  defaultBilledOn: string;
  action: (formData: FormData) => Promise<void>;
  fieldError: (name: string) => string | undefined;
};

/** Registros de facturación no fiscal con referencia obligatoria a la factura emitida fuera de MMI. */
export function BillingSection(props: BillingSectionProps) {
  const c = copy[props.locale];
  const date = new Intl.DateTimeFormat(props.locale === "en" ? "en-US" : "es-CR", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  return (
    <section aria-labelledby="billing-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="billing-title" className="text-lg font-bold text-fg">
          {c.title}
        </h2>
        <p className="text-sm text-fg-muted">{c.lead}</p>
      </div>
      {props.rows.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-4 text-sm text-fg-muted">
          {c.empty}
        </p>
      ) : (
        <ul aria-label={c.title} className="flex flex-col gap-2">
          {props.rows.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4 text-sm"
            >
              <span className="font-semibold text-fg">{row.reference}</span>
              <span className="tabular-nums text-fg-muted">
                {date.format(new Date(`${row.billedOn}T00:00:00Z`))}
              </span>
              <span className="tabular-nums text-fg">
                {formatMoney(row.amount, row.currency, props.locale)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <form
        action={props.action}
        aria-label={c.add}
        className="grid gap-4 rounded-lg border border-border bg-surface p-4 md:grid-cols-2"
      >
        <FormField
          id="billing-amount"
          name="amount"
          label={c.amount}
          inputMode="decimal"
          className="tabular-nums"
          error={props.fieldError("amount")}
        />
        <div className="flex flex-col gap-2">
          <Label htmlFor="billing-currency">{c.currency}</Label>
          <select
            id="billing-currency"
            name="currency"
            defaultValue="CRC"
            className="h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg"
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
          error={props.fieldError("externalInvoiceRef")}
        />
        <FormField
          id="billing-date"
          name="billedOn"
          type="date"
          label={c.billedOn}
          defaultValue={props.defaultBilledOn}
          error={props.fieldError("billedOn")}
        />
        <Button type="submit" variant="outline" className="h-11 w-fit px-6">
          {c.add}
        </Button>
      </form>
    </section>
  );
}
