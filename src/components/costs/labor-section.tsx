import { FormField } from "@/components/quotes/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { defineCopy } from "@/i18n/locale";
import { formatMoney } from "@/lib/money/tax";

const copy = defineCopy({
  es: {
    title: "Mano de obra",
    empty: "Todavía no hay horas registradas.",
    technician: "Técnico",
    chooseTechnician: "Elija el técnico",
    hours: "Horas",
    rate: "Tarifa registrada",
    cost: "Costo",
    add: "Registrar horas",
    noTechnicians: "La orden no tiene técnicos asignados.",
  },
  en: {
    title: "Labor",
    empty: "No hours have been recorded yet.",
    technician: "Technician",
    chooseTechnician: "Choose the technician",
    hours: "Hours",
    rate: "Recorded rate",
    cost: "Cost",
    add: "Record hours",
    noTechnicians: "The order has no assigned technicians.",
  },
});

export type LaborRow = { id: string; name: string; hours: number; rate: number };

type LaborSectionProps = {
  locale: "es" | "en";
  currency: string;
  rows: LaborRow[];
  technicians: { id: string; name: string }[];
  canAdd: boolean;
  action: (formData: FormData) => Promise<void>;
  fieldError: (name: string) => string | undefined;
};

/** Horas por técnico con la tarifa guardada al registrarlas, y el formulario "Registrar horas" (orders.assign). */
export function LaborSection(props: LaborSectionProps) {
  const c = copy[props.locale];
  const money = (value: number) => formatMoney(value, props.currency, props.locale);
  const hours = new Intl.NumberFormat(props.locale === "en" ? "en-US" : "es-CR", {
    maximumFractionDigits: 2,
  });
  const th = "px-4 py-3 font-semibold";
  const userError = props.fieldError("userId");

  return (
    <section aria-labelledby="labor-title" className="flex flex-col gap-4">
      <h2 id="labor-title" className="text-lg font-bold text-fg">
        {c.title}
      </h2>
      {props.rows.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-4 text-sm text-fg-muted">
          {c.empty}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table aria-label={c.title} className="w-full text-left text-sm">
            <thead className="border-b border-border text-fg-muted">
              <tr>
                <th className={th}>{c.technician}</th>
                <th className={`${th} text-right`}>{c.hours}</th>
                <th className={`${th} text-right`}>{c.rate}</th>
                <th className={`${th} text-right`}>{c.cost}</th>
              </tr>
            </thead>
            <tbody>
              {props.rows.map((row) => (
                <tr key={row.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 text-fg">{row.name}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-fg">
                    {hours.format(row.hours)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-fg">{money(row.rate)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-fg">
                    {money(Math.round(row.hours * row.rate * 100) / 100)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {props.canAdd ? (
        props.technicians.length === 0 ? (
          <p className="text-sm text-fg-muted">{c.noTechnicians}</p>
        ) : (
          <form
            action={props.action}
            aria-label={c.add}
            className="grid gap-4 rounded-lg border border-border bg-surface p-4 sm:grid-cols-[1fr_10rem_auto] sm:items-end"
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor="labor-user">{c.technician}</Label>
              <select
                id="labor-user"
                name="userId"
                defaultValue=""
                aria-invalid={userError ? true : undefined}
                aria-describedby={userError ? "labor-user-error" : undefined}
                className="h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg"
              >
                <option value="" disabled>
                  {c.chooseTechnician}
                </option>
                {props.technicians.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              {userError ? (
                <p id="labor-user-error" className="text-sm text-destructive">
                  {userError}
                </p>
              ) : null}
            </div>
            <FormField
              id="labor-hours"
              name="hours"
              label={c.hours}
              inputMode="decimal"
              className="tabular-nums"
              error={props.fieldError("hours")}
            />
            <Button type="submit" className="h-11 px-6">
              {c.add}
            </Button>
          </form>
        )
      ) : null}
    </section>
  );
}
