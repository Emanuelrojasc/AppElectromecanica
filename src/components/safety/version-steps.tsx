import { Badge } from "@/components/ui/badge";
import type { RiskKind, SafetyResponseType, SafetyStepKind } from "@/lib/validation/safety";

export type VersionStep = {
  position: number;
  kind: SafetyStepKind;
  instruction: string;
  requiresEvidence: boolean;
  isCritical: boolean;
  responseType: SafetyResponseType;
};

export type VersionStepsLabels = {
  risks: string;
  noRisks: string;
  steps: string;
  noSteps: string;
  step: string;
  critical: string;
  evidence: string;
  response: string;
  riskKinds: Record<RiskKind, string>;
  stepKinds: Record<SafetyStepKind, string>;
  responseTypes: Record<SafetyResponseType, string>;
};

type VersionStepsProps = {
  risks: RiskKind[];
  steps: VersionStep[];
  labels: VersionStepsLabels;
};

/** Riesgos declarados y pasos de una versión de procedimiento (solo lectura). */
export function VersionSteps({ risks, steps, labels }: VersionStepsProps) {
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <section aria-labelledby="risks-heading" className="flex flex-col gap-3">
        <h2 id="risks-heading" className="text-lg font-bold text-fg">
          {labels.risks}
        </h2>
        {risks.length === 0 ? (
          <p className="text-sm text-fg-muted">{labels.noRisks}</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {risks.map((risk) => (
              <li key={risk}>
                <Badge variant="outline">{labels.riskKinds[risk]}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="steps-heading" className="flex flex-col gap-3">
        <h2 id="steps-heading" className="text-lg font-bold text-fg">
          {labels.steps}
        </h2>
        {steps.length === 0 ? <p className="text-sm text-fg-muted">{labels.noSteps}</p> : null}
        <ol className="flex flex-col gap-3">
          {steps.map((step) => (
            <li
              key={step.position}
              aria-label={`${labels.step} ${step.position}`}
              className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-fg tabular-nums">
                  {labels.step} {step.position}
                </span>
                <Badge variant="secondary">{labels.stepKinds[step.kind]}</Badge>
                {step.isCritical ? <Badge variant="destructive">{labels.critical}</Badge> : null}
                {step.requiresEvidence ? <Badge variant="outline">{labels.evidence}</Badge> : null}
              </div>
              <p className="text-base text-fg">{step.instruction}</p>
              <p className="text-sm text-fg-muted">
                {labels.response}: {labels.responseTypes[step.responseType]}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
