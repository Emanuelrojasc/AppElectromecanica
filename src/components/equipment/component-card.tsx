import { FormField } from "@/components/quotes/form-field";
import { Button } from "@/components/ui/button";
import { defineCopy, type Locale } from "@/i18n/locale";
import type { LifespanLevel, LifespanStatus } from "@/lib/lifespan/compute";

const copy = defineCopy({
  es: {
    installedOn: "Instalado",
    life: "Vida útil",
    years: "años",
    consumed: "Consumido",
    estimated: "Reemplazo estimado",
    cycle: "Ciclo",
    none: "—",
    replaceTitle: "Registrar reemplazo",
    replacedOn: "Fecha del reemplazo",
    reason: "Motivo",
    replace: "Registrar reemplazo",
    history: "Historial de reemplazos",
    noHistory: "Sin reemplazos registrados.",
  },
  en: {
    installedOn: "Installed",
    life: "Service life",
    years: "years",
    consumed: "Consumed",
    estimated: "Estimated replacement",
    cycle: "Cycle",
    none: "—",
    replaceTitle: "Record replacement",
    replacedOn: "Replacement date",
    reason: "Reason",
    replace: "Record replacement",
    history: "Replacement history",
    noHistory: "No replacements recorded.",
  },
});

/** Color de §7 por nivel; el texto del nivel siempre acompaña al color. */
const levelClass: Record<LifespanLevel, string> = {
  green: "border-success text-success-fg",
  yellow: "border-warning text-warning-fg",
  red: "border-destructive text-destructive",
  unknown: "border-border text-fg-muted",
};
const dotClass: Record<LifespanLevel, string> = {
  green: "bg-success",
  yellow: "bg-warning",
  red: "bg-destructive",
  unknown: "bg-fg-muted",
};

export type ComponentCardData = {
  id: string;
  name: string;
  installedOn: string | null;
  expectedLifeYears: number | null;
  cycle: number;
  status: LifespanStatus;
  replacements: { id: string; replacedOn: string; reason: string }[];
};

type ComponentCardProps = {
  locale: Locale;
  component: ComponentCardData;
  today: string;
  canEdit: boolean;
  replaceAction: (formData: FormData) => Promise<void>;
  fieldError: (name: string) => string | undefined;
};

/** Componente con semáforo de vida útil, formulario de reemplazo (equipment.edit) e historial. */
export function ComponentCard({
  locale,
  component,
  today,
  canEdit,
  replaceAction,
  fieldError,
}: ComponentCardProps) {
  const c = copy[locale];
  const date = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const fmt = (value: string | null | undefined) =>
    value ? date.format(new Date(`${value}T00:00:00Z`)) : c.none;
  const { status } = component;
  const pct =
    status.pctConsumed === undefined
      ? c.none
      : `${status.pctConsumed.toLocaleString(locale === "en" ? "en-US" : "es-CR")} %`;
  const formId = `replace-${component.id}`;

  return (
    <li
      aria-label={component.name}
      className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-bold text-fg">{component.name}</h3>
        <span
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm font-semibold ${levelClass[status.level]}`}
        >
          <span aria-hidden="true" className={`size-2 rounded-full ${dotClass[status.level]}`} />
          {status.levelLabel[locale]}
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-5">
        {[
          [c.installedOn, fmt(component.installedOn)],
          [
            c.life,
            component.expectedLifeYears ? `${component.expectedLifeYears} ${c.years}` : c.none,
          ],
          [c.consumed, pct],
          [c.estimated, fmt(status.estimatedReplacement)],
          [c.cycle, String(component.cycle)],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col gap-1">
            <dt className="text-fg-muted">{label}</dt>
            <dd className="tabular-nums text-fg">{value}</dd>
          </div>
        ))}
      </dl>
      {canEdit ? (
        <form
          action={replaceAction}
          aria-label={`${c.replaceTitle}: ${component.name}`}
          className="grid gap-4 md:grid-cols-[auto_1fr_auto] md:items-end"
        >
          <FormField
            id={`${formId}-date`}
            name="replacedOn"
            type="date"
            label={c.replacedOn}
            defaultValue={today}
            max={today}
            error={fieldError("replacedOn")}
          />
          <FormField
            id={`${formId}-reason`}
            name="reason"
            label={c.reason}
            maxLength={500}
            error={fieldError("reason")}
          />
          <Button type="submit" variant="outline" className="h-11 w-fit px-6">
            {c.replace}
          </Button>
        </form>
      ) : null}
      <section aria-label={`${c.history}: ${component.name}`} className="flex flex-col gap-2">
        <h4 className="text-sm font-semibold text-fg">{c.history}</h4>
        {component.replacements.length === 0 ? (
          <p className="text-sm text-fg-muted">{c.noHistory}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {component.replacements.map((r) => (
              <li key={r.id} className="flex flex-wrap gap-2">
                <span className="tabular-nums text-fg-muted">{fmt(r.replacedOn)}</span>
                <span className="text-fg">{r.reason}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </li>
  );
}
