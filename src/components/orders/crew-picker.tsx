import { Label } from "@/components/ui/label";

export type CrewPickerLabels = {
  title: string;
  inCrew: string;
  lead: string;
  noLead: string;
  empty: string;
};

type CrewPickerProps = {
  members: { id: string; name: string }[];
  labels: CrewPickerLabels;
  error?: string;
};

/** Cuadrilla: checkbox "En la cuadrilla" (`crew`) y radio "Líder" (`lead`, a lo sumo uno). */
export function CrewPicker({ members, labels, error }: CrewPickerProps) {
  return (
    <fieldset
      aria-describedby={error ? "crew-error" : undefined}
      aria-invalid={error ? true : undefined}
      className="flex flex-col gap-3"
    >
      <legend className="mb-3 text-lg font-bold text-fg">{labels.title}</legend>
      {members.length === 0 ? <p className="text-sm text-fg-muted">{labels.empty}</p> : null}
      <ul className="flex flex-col gap-2">
        {members.map((member) => (
          <li
            key={member.id}
            className="flex flex-wrap items-center gap-4 rounded-lg border border-border bg-surface px-4 py-2"
          >
            <span className="min-w-40 flex-1 text-sm font-medium text-fg">{member.name}</span>
            <div className="flex min-h-11 items-center gap-2">
              <input
                id={`crew-${member.id}`}
                type="checkbox"
                name="crew"
                value={member.id}
                aria-label={`${labels.inCrew}: ${member.name}`}
                className="size-5 accent-primary"
              />
              <Label htmlFor={`crew-${member.id}`} className="font-normal" aria-hidden="true">
                {labels.inCrew}
              </Label>
            </div>
            <div className="flex min-h-11 items-center gap-2">
              <input
                id={`lead-${member.id}`}
                type="radio"
                name="lead"
                value={member.id}
                aria-label={`${labels.lead}: ${member.name}`}
                className="size-5 accent-primary"
              />
              <Label htmlFor={`lead-${member.id}`} className="font-normal" aria-hidden="true">
                {labels.lead}
              </Label>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex min-h-11 items-center gap-2">
        <input
          id="lead-none"
          type="radio"
          name="lead"
          value=""
          defaultChecked
          className="size-5 accent-primary"
        />
        <Label htmlFor="lead-none" className="font-normal">
          {labels.noLead}
        </Label>
      </div>
      {error ? (
        <p id="crew-error" role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
