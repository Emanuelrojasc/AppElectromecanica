import type { WizardCopy } from "@/lib/tech/wizard-copy";
import type { WizardData } from "./wizard-types";

type StepProps = { data: WizardData; copy: WizardCopy };

const itemClass = "flex flex-col gap-2 rounded-lg border border-border p-4";
const emptyClass = "rounded-lg border border-border p-4 text-sm text-fg-muted";

export function ActivitiesSummary({ data, copy }: StepProps) {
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
