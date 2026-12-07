import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defineCopy } from "@/i18n/locale";
import { COST_CURRENCIES } from "@/lib/validation/costs";

const copy = defineCopy({
  es: {
    title: "Tarifas por hora",
    lead: "Cambiar una tarifa no altera las horas ya registradas.",
    rate: (name: string) => `Tarifa por hora de ${name}`,
    currency: (name: string) => `Moneda de ${name}`,
    save: "Guardar tarifa",
    empty: "La orden no tiene técnicos asignados.",
  },
  en: {
    title: "Hourly rates",
    lead: "Changing a rate does not alter hours already recorded.",
    rate: (name: string) => `Hourly rate for ${name}`,
    currency: (name: string) => `Currency for ${name}`,
    save: "Save rate",
    empty: "The order has no assigned technicians.",
  },
});

export type RateRow = { userId: string; name: string; hourlyCost: number | null; currency: string };

type RatesSectionProps = {
  locale: "es" | "en";
  rows: RateRow[];
  action: (formData: FormData) => Promise<void>;
  errorFor: (userId: string) => string | undefined;
};

/** Tarifa editable de cada técnico asignado a la orden (costs.view). */
export function RatesSection({ locale, rows, action, errorFor }: RatesSectionProps) {
  const c = copy[locale];
  return (
    <section aria-labelledby="rates-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="rates-title" className="text-lg font-bold text-fg">
          {c.title}
        </h2>
        <p className="text-sm text-fg-muted">{c.lead}</p>
      </div>
      {rows.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-4 text-sm text-fg-muted">
          {c.empty}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => {
            const id = `rate-${row.userId}`;
            const error = errorFor(row.userId);
            return (
              <li key={row.userId}>
                <form
                  action={action}
                  className="grid gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-[1fr_10rem_7rem_auto] sm:items-end"
                >
                  <input type="hidden" name="userId" value={row.userId} />
                  <p className="text-base font-semibold text-fg">{row.name}</p>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor={id} className="sr-only">
                      {c.rate(row.name)}
                    </Label>
                    <Input
                      id={id}
                      name="hourlyCost"
                      inputMode="decimal"
                      defaultValue={row.hourlyCost === null ? "" : String(row.hourlyCost)}
                      className="h-11 tabular-nums"
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? `${id}-error` : undefined}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor={`${id}-currency`} className="sr-only">
                      {c.currency(row.name)}
                    </Label>
                    <select
                      id={`${id}-currency`}
                      name="currency"
                      defaultValue={row.currency}
                      className="h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg"
                    >
                      {COST_CURRENCIES.map((currency) => (
                        <option key={currency} value={currency}>
                          {currency}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button type="submit" variant="outline" className="h-11 px-4">
                    {c.save}
                  </Button>
                  {error ? (
                    <p id={`${id}-error`} className="text-sm text-destructive sm:col-span-4">
                      {error}
                    </p>
                  ) : null}
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
