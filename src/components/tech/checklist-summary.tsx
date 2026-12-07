import { Badge } from "@/components/ui/badge";
import type { WizardCopy } from "@/lib/tech/wizard-copy";
import type { WizardData } from "./wizard-types";

type StepProps = { data: WizardData; copy: WizardCopy };

const itemClass = "flex flex-col gap-2 rounded-lg border border-border p-4";
const emptyClass = "rounded-lg border border-border p-4 text-sm text-fg-muted";

/** Checklist por equipo con los resultados ya registrados, en solo lectura (se completa en el paso 44). */
export function ChecklistSummary({ data, copy }: StepProps) {
  return (
    <div className="flex flex-col gap-6">
      {data.equipment.map((equipment) => (
        <section key={equipment.id} className="flex flex-col gap-3">
          <h3 className="text-base font-bold text-fg">{equipment.label}</h3>
          {equipment.steps.length === 0 ? (
            <p className={emptyClass}>{copy.noChecklist}</p>
          ) : (
            <ol className="flex flex-col gap-3">
              {equipment.steps.map((step) => (
                <li key={step.id} className={itemClass}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-fg">
                      {step.position}. {step.name}
                      {step.unit ? ` (${step.unit})` : ""}
                    </span>
                    {step.isRequired ? <Badge variant="outline">{copy.required}</Badge> : null}
                    {step.isOutOfRange ? (
                      <Badge variant="destructive">{copy.outOfRange}</Badge>
                    ) : null}
                  </div>
                  <p className="text-sm text-fg-muted">{step.instruction}</p>
                  <p className="text-base tabular-nums text-fg">{step.value ?? copy.pending}</p>
                </li>
              ))}
            </ol>
          )}
        </section>
      ))}
    </div>
  );
}
