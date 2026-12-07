import type { WizardCopy } from "@/lib/tech/wizard-copy";
import type { WizardData } from "./wizard-types";

type StepProps = { data: WizardData; copy: WizardCopy };

const emptyClass = "rounded-lg border border-border p-4 text-sm text-fg-muted";

export function PhotosSummary({ copy }: StepProps) {
  return <p className={emptyClass}>{copy.noPhotos}</p>;
}
