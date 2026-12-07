import { Label } from "@/components/ui/label";

export type PickerEquipment = {
  id: string;
  label: string;
  /** Plantillas activas del tipo de este equipo; la primera queda elegida por defecto. */
  templates: { id: string; name: string }[];
};

export type EquipmentPickerLabels = {
  title: string;
  template: string;
  noTemplate: string;
  empty: string;
};

type EquipmentPickerProps = {
  equipment: PickerEquipment[];
  preselected: string[];
  labels: EquipmentPickerLabels;
  error?: string;
};

/**
 * Equipos de la sede elegida (checkbox `equipment`) y la plantilla de checklist de cada uno
 * (`template.<id>`; vacío = sin checklist).
 */
export function EquipmentPicker({ equipment, preselected, labels, error }: EquipmentPickerProps) {
  return (
    <fieldset
      aria-describedby={error ? "equipment-error" : undefined}
      aria-invalid={error ? true : undefined}
      className="flex flex-col gap-3"
    >
      <legend className="mb-3 text-lg font-bold text-fg">{labels.title}</legend>
      {equipment.length === 0 ? <p className="text-sm text-fg-muted">{labels.empty}</p> : null}
      <ul className="flex flex-col gap-3">
        {equipment.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center gap-4 rounded-lg border border-border bg-surface p-4"
          >
            <div className="flex min-h-11 flex-1 items-center gap-3">
              <input
                id={`equipment-${item.id}`}
                type="checkbox"
                name="equipment"
                value={item.id}
                defaultChecked={preselected.includes(item.id)}
                className="size-5 accent-primary"
              />
              <Label htmlFor={`equipment-${item.id}`} className="font-medium">
                {item.label}
              </Label>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`template-${item.id}`} className="text-fg-muted">
                {labels.template}
              </Label>
              <select
                id={`template-${item.id}`}
                name={`template.${item.id}`}
                defaultValue={item.templates[0]?.id ?? ""}
                className="h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg"
              >
                <option value="">{labels.noTemplate}</option>
                {item.templates.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.name}
                  </option>
                ))}
              </select>
            </div>
          </li>
        ))}
      </ul>
      {error ? (
        <p id="equipment-error" role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
