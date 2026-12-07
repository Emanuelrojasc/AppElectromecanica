import type { WizardCopy } from "@/lib/tech/wizard-copy";
import type { WizardData } from "./wizard-types";

type StepProps = { data: WizardData; copy: WizardCopy };

const itemClass = "flex flex-col gap-2 rounded-lg border border-border p-4";

/** Resumen de avance; el cierre real (firma, informe) llega en los pasos 47–49. */
export function ClosingSummary({ data, copy }: StepProps) {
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
