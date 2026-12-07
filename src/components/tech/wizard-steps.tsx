import { Badge } from "@/components/ui/badge";
import type { WizardCopy } from "@/lib/tech/wizard-copy";
import type { WizardData } from "./wizard-types";

type StepProps = { data: WizardData; copy: WizardCopy };

const itemClass = "flex flex-col gap-2 rounded-lg border border-border p-4";
const emptyClass = "rounded-lg border border-border p-4 text-sm text-fg-muted";

/** Pasos de seguridad del snapshot con su respuesta, en solo lectura (se responden en el paso 43). */
export function SafetyStep({ data, copy }: StepProps) {
  if (data.safety.length === 0) return <p className={emptyClass}>{copy.noSafety}</p>;
  return (
    <ol className="flex flex-col gap-3">
      {data.safety.map((step) => (
        <li key={step.id} className={itemClass}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold tabular-nums text-fg-muted">
              {step.position}.
            </span>
            {step.isCritical ? <Badge variant="destructive">{copy.critical}</Badge> : null}
          </div>
          <p className="text-base text-fg">{step.instruction}</p>
          <p className="text-sm text-fg-muted">{step.response ?? copy.pending}</p>
        </li>
      ))}
    </ol>
  );
}

/** Checklist por equipo con los resultados ya registrados, en solo lectura (se completa en el paso 44). */
export function ChecklistStep({ data, copy }: StepProps) {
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

export function PhotosStep({ copy }: StepProps) {
  return <p className={emptyClass}>{copy.noPhotos}</p>;
}

export function ActivitiesStep({ data, copy }: StepProps) {
  if (data.activities.length === 0) return <p className={emptyClass}>{copy.noActivities}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {data.activities.map((activity) => (
        <li key={activity} className={itemClass}>
          {activity}
        </li>
      ))}
    </ul>
  );
}

/** Resumen de avance; el cierre real (firma, informe) llega en los pasos 47–49. */
export function ClosingStep({ data, copy }: StepProps) {
  const safetyAnswered = data.safety.filter((step) => step.response !== null).length;
  const steps = data.equipment.flatMap((equipment) => equipment.steps);
  const checklistAnswered = steps.filter((step) => step.value !== null).length;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-base text-fg-muted">{copy.closingLead}</p>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div className={itemClass}>
          <dt className="text-sm text-fg-muted">{copy.safetyDone}</dt>
          <dd className="text-2xl font-bold tabular-nums text-fg">
            {safetyAnswered} / {data.safety.length}
          </dd>
        </div>
        <div className={itemClass}>
          <dt className="text-sm text-fg-muted">{copy.checklistDone}</dt>
          <dd className="text-2xl font-bold tabular-nums text-fg">
            {checklistAnswered} / {steps.length}
          </dd>
        </div>
      </dl>
    </div>
  );
}
