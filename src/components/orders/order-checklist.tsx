import { Badge } from "@/components/ui/badge";

export type ChecklistStep = {
  id: string;
  position: number;
  name: string;
  unit: string | null;
  instruction: string;
  isRequired: boolean;
  result: {
    number: number | null;
    text: string | null;
    boolean: boolean | null;
    outOfRange: boolean;
  } | null;
};

export type ChecklistEquipment = { id: string; label: string; steps: ChecklistStep[] };

export type OrderChecklistLabels = {
  title: string;
  step: string;
  result: string;
  pending: string;
  outOfRange: string;
  required: string;
  noChecklist: string;
  yes: string;
  no: string;
};

type OrderChecklistProps = {
  equipment: ChecklistEquipment[];
  labels: OrderChecklistLabels;
  numberFormat: Intl.NumberFormat;
};

function resultText(step: ChecklistStep, labels: OrderChecklistLabels, nf: Intl.NumberFormat) {
  const r = step.result;
  if (!r) return labels.pending;
  if (r.number !== null)
    return step.unit ? `${nf.format(r.number)} ${step.unit}` : nf.format(r.number);
  if (r.boolean !== null) return r.boolean ? labels.yes : labels.no;
  return r.text ?? labels.pending;
}

/** Equipos de la orden con los pasos de su snapshot y el resultado de cada uno. */
export function OrderChecklist({ equipment, labels, numberFormat }: OrderChecklistProps) {
  return (
    <section aria-labelledby="checklist-heading" className="flex flex-col gap-4">
      <h2 id="checklist-heading" className="text-lg font-bold text-fg">
        {labels.title}
      </h2>
      {equipment.map((item) => (
        <article
          key={item.id}
          aria-label={item.label}
          className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4"
        >
          <h3 className="font-bold text-fg">{item.label}</h3>
          {item.steps.length === 0 ? (
            <p className="text-sm text-fg-muted">{labels.noChecklist}</p>
          ) : (
            <ol className="flex flex-col divide-y divide-border">
              {item.steps.map((step) => (
                <li key={step.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 py-3">
                  <div className="flex min-w-48 flex-1 flex-col gap-1">
                    <p className="text-sm font-semibold text-fg">
                      <span className="tabular-nums">
                        {labels.step} {step.position}
                      </span>{" "}
                      · {step.name}
                    </p>
                    <p className="text-sm text-fg-muted">{step.instruction}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {step.isRequired ? <Badge variant="outline">{labels.required}</Badge> : null}
                    <span
                      className={
                        step.result?.outOfRange
                          ? "text-sm font-semibold text-destructive tabular-nums"
                          : "text-sm text-fg tabular-nums"
                      }
                    >
                      {labels.result}: {resultText(step, labels, numberFormat)}
                    </span>
                    {step.result?.outOfRange ? (
                      <Badge variant="destructive">{labels.outOfRange}</Badge>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </article>
      ))}
    </section>
  );
}
