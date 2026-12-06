import { getLocale } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { EQUIPMENT_STATUSES, type EquipmentStatus } from "@/lib/validation/equipment";

type Option = { value: string; label: string };
type OptionGroup = { label: string; options: Option[] };

export type EquipmentFormValues = {
  id: string;
  location: string;
  equipmentTypeId: string;
  status: EquipmentStatus;
  internalCode: string;
  locationDetail: string | null;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  installedOn: string | null;
  lastMaintenanceOn: string | null;
  preventiveFrequencyDays: number | null;
};

type EquipmentFormProps = {
  action: (formData: FormData) => Promise<void>;
  /** null = alta de un equipo nuevo. */
  equipment: EquipmentFormValues | null;
  /** Sedes agrupadas por cliente; el valor de cada opción es "clientId|siteId". */
  siteGroups: OptionGroup[];
  types: Option[];
  canEdit: boolean;
  fieldErrors: Record<string, string | undefined>;
  saved: boolean;
  errorText?: string;
};

const copy = defineCopy({
  es: {
    location: "Cliente y sede",
    equipmentTypeId: "Tipo de equipo",
    status: "Estado",
    internalCode: "Código interno",
    locationDetail: "Ubicación en la sede",
    brand: "Marca",
    model: "Modelo",
    serialNumber: "Número de serie",
    installedOn: "Fecha de instalación",
    lastMaintenanceOn: "Último mantenimiento",
    preventiveFrequencyDays: "Frecuencia preventiva (días)",
    choose: "Elija una opción",
    save: "Guardar equipo",
    saved: "Equipo guardado.",
    operational: "Operativo",
    faulty: "Con falla",
    out_of_service: "Fuera de servicio",
  },
  en: {
    location: "Client and site",
    equipmentTypeId: "Equipment type",
    status: "Status",
    internalCode: "Internal code",
    locationDetail: "Location at the site",
    brand: "Brand",
    model: "Model",
    serialNumber: "Serial number",
    installedOn: "Installation date",
    lastMaintenanceOn: "Last maintenance",
    preventiveFrequencyDays: "Preventive frequency (days)",
    choose: "Choose an option",
    save: "Save equipment",
    saved: "Equipment saved.",
    operational: "Operational",
    faulty: "Faulty",
    out_of_service: "Out of service",
  },
});

const TEXT_FIELDS = [
  { name: "internalCode", type: "text" },
  { name: "locationDetail", type: "text" },
  { name: "brand", type: "text" },
  { name: "model", type: "text" },
  { name: "serialNumber", type: "text" },
  { name: "installedOn", type: "date" },
  { name: "lastMaintenanceOn", type: "date" },
  { name: "preventiveFrequencyDays", type: "number" },
] as const;

/** Datos generales de un equipo (alta o edición), enviados a una server action por `action=`. */
export async function EquipmentForm({
  action,
  equipment,
  siteGroups,
  types,
  canEdit,
  fieldErrors,
  saved,
  errorText,
}: EquipmentFormProps) {
  const c = copy[resolveLocale(await getLocale())];
  const selects = [
    { name: "location", value: equipment?.location ?? "", groups: siteGroups, placeholder: true },
    {
      name: "equipmentTypeId",
      value: equipment?.equipmentTypeId ?? "",
      groups: [{ label: "", options: types }],
      placeholder: true,
    },
    {
      name: "status",
      value: equipment?.status ?? "operational",
      groups: [{ label: "", options: EQUIPMENT_STATUSES.map((s) => ({ value: s, label: c[s] })) }],
      placeholder: false,
    },
  ] as const;
  const a11y = (name: string) =>
    fieldErrors[name] ? { "aria-invalid": true as const, "aria-describedby": `${name}-error` } : {};
  const errorOf = (name: string) =>
    fieldErrors[name] ? (
      <p id={`${name}-error`} className="text-sm text-destructive">
        {fieldErrors[name]}
      </p>
    ) : null;

  return (
    <form
      action={action}
      aria-label={c.save}
      className="flex max-w-3xl flex-col gap-4 rounded-lg border border-border bg-surface p-6"
    >
      {saved ? (
        <p role="status" className="text-sm text-success">
          {c.saved}
        </p>
      ) : null}
      {errorText ? (
        <p role="alert" className="text-sm text-destructive">
          {errorText}
        </p>
      ) : null}
      <input type="hidden" name="equipmentId" value={equipment?.id ?? "new"} />
      <fieldset disabled={!canEdit} className="grid gap-4 md:grid-cols-2">
        {selects.map((field) => (
          <div key={field.name} className="flex flex-col gap-2">
            <Label htmlFor={field.name}>{c[field.name]}</Label>
            <select
              id={field.name}
              name={field.name}
              defaultValue={field.value}
              className="h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg"
              {...a11y(field.name)}
            >
              {field.placeholder ? <option value="">{c.choose}</option> : null}
              {field.groups.map((group) => {
                const options = group.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {group.label ? `${group.label} — ${option.label}` : option.label}
                  </option>
                ));
                return group.label ? (
                  <optgroup key={group.label} label={group.label}>
                    {options}
                  </optgroup>
                ) : (
                  options
                );
              })}
            </select>
            {errorOf(field.name)}
          </div>
        ))}
        {TEXT_FIELDS.map((field) => (
          <div key={field.name} className="flex flex-col gap-2">
            <Label htmlFor={field.name}>{c[field.name]}</Label>
            <Input
              id={field.name}
              name={field.name}
              type={field.type}
              defaultValue={equipment?.[field.name] ?? ""}
              className="h-11"
              {...a11y(field.name)}
            />
            {errorOf(field.name)}
          </div>
        ))}
      </fieldset>
      {canEdit ? (
        <Button
          type="submit"
          className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
        >
          {c.save}
        </Button>
      ) : null}
    </form>
  );
}
