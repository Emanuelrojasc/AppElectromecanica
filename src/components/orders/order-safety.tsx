import { Badge } from "@/components/ui/badge";

export type SafetyStepView = {
  id: string;
  position: number;
  instruction: string;
  isCritical: boolean;
  response: string | null;
};

export type OrderSafetyLabels = {
  title: string;
  critical: string;
  answered: string;
  pending: string;
  empty: string;
};

/** Pasos de seguridad del snapshot de la orden y si ya se respondieron. */
export function OrderSafety({
  steps,
  labels,
}: {
  steps: SafetyStepView[];
  labels: OrderSafetyLabels;
}) {
  return (
    <section aria-labelledby="safety-heading" className="flex flex-col gap-3">
      <h2 id="safety-heading" className="text-lg font-bold text-fg">
        {labels.title}
      </h2>
      {steps.length === 0 ? <p className="text-sm text-fg-muted">{labels.empty}</p> : null}
      <ol className="flex flex-col gap-2">
        {steps.map((step) => (
          <li
            key={step.id}
            className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3"
          >
            <span className="text-sm font-semibold text-fg tabular-nums">{step.position}.</span>
            <span className="min-w-48 flex-1 text-sm text-fg">{step.instruction}</span>
            {step.isCritical ? <Badge variant="destructive">{labels.critical}</Badge> : null}
            <Badge variant={step.response ? "secondary" : "outline"}>
              {step.response ? `${labels.answered}: ${step.response}` : labels.pending}
            </Badge>
          </li>
        ))}
      </ol>
    </section>
  );
}
