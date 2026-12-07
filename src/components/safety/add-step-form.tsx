import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  SAFETY_RESPONSE_TYPES,
  SAFETY_STEP_KINDS,
  type SafetyResponseType,
  type SafetyStepKind,
} from "@/lib/validation/safety";

export type AddStepFormLabels = {
  title: string;
  kind: string;
  instruction: string;
  response: string;
  critical: string;
  evidence: string;
  add: string;
  stepKinds: Record<SafetyStepKind, string>;
  responseTypes: Record<SafetyResponseType, string>;
};

type AddStepFormProps = {
  labels: AddStepFormLabels;
  action: (formData: FormData) => Promise<void>;
  /** Mensaje de validación de la instrucción, si el último envío falló. */
  instructionError?: string;
};

/** Formulario para agregar un paso al final de un borrador. */
export function AddStepForm({ labels, action, instructionError }: AddStepFormProps) {
  const selectClass = "h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg";
  return (
    <form
      action={action}
      aria-label={labels.title}
      className="flex max-w-3xl flex-col gap-4 rounded-lg border border-border bg-surface p-6"
    >
      <h2 className="text-lg font-bold text-fg">{labels.title}</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="step-kind">{labels.kind}</Label>
          <select id="step-kind" name="kind" className={selectClass}>
            {SAFETY_STEP_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {labels.stepKinds[kind]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="step-response">{labels.response}</Label>
          <select id="step-response" name="responseType" className={selectClass}>
            {SAFETY_RESPONSE_TYPES.map((type) => (
              <option key={type} value={type}>
                {labels.responseTypes[type]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="step-instruction">{labels.instruction}</Label>
        <Textarea
          id="step-instruction"
          name="instruction"
          aria-invalid={instructionError ? true : undefined}
          aria-describedby={instructionError ? "step-instruction-error" : undefined}
        />
        {instructionError ? (
          <p id="step-instruction-error" className="text-sm text-destructive">
            {instructionError}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        {(["isCritical", "requiresEvidence"] as const).map((flag) => (
          <div key={flag} className="flex min-h-11 items-center gap-2">
            <input
              id={`step-${flag}`}
              name={flag}
              type="checkbox"
              className="size-4 accent-primary"
            />
            <Label htmlFor={`step-${flag}`} className="font-normal">
              {flag === "isCritical" ? labels.critical : labels.evidence}
            </Label>
          </div>
        ))}
      </div>
      <Button type="submit" className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90">
        {labels.add}
      </Button>
    </form>
  );
}
