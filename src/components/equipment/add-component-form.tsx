import { FormField } from "@/components/quotes/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { defineCopy, type Locale } from "@/i18n/locale";
import { LIFE_SOURCES, type LifeSource } from "@/lib/validation/components";

const copy = defineCopy({
  es: {
    title: "Agregar componente",
    name: "Nombre",
    template: "Plantilla (opcional)",
    noTemplate: "Sin plantilla",
    manufacturer: "Fabricante (opcional)",
    model: "Modelo (opcional)",
    installedOn: "Fecha de instalación",
    lifeYears: "Vida útil (años)",
    lifeHint: "Si la deja vacía, se usa la de la plantilla.",
    lifeSource: "Origen de la vida útil",
    noSource: "Sin indicar",
    submit: "Agregar componente",
  },
  en: {
    title: "Add component",
    name: "Name",
    template: "Template (optional)",
    noTemplate: "No template",
    manufacturer: "Manufacturer (optional)",
    model: "Model (optional)",
    installedOn: "Installation date",
    lifeYears: "Service life (years)",
    lifeHint: "Leave it empty to use the template's.",
    lifeSource: "Service life source",
    noSource: "Not stated",
    submit: "Add component",
  },
});

const sourceLabel: Record<LifeSource, { es: string; en: string }> = {
  manufacturer: { es: "Fabricante", en: "Manufacturer" },
  internal_policy: { es: "Política interna", en: "Internal policy" },
  client: { es: "Cliente", en: "Client" },
};

const selectClass = "h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg";

type AddComponentFormProps = {
  locale: Locale;
  templates: { id: string; name: string; defaultLifeYears: number | null }[];
  action: (formData: FormData) => Promise<void>;
  fieldError: (name: string) => string | undefined;
  formError?: string;
};

/** Alta de un componente del equipo (addEquipmentComponent, paso 32). */
export function AddComponentForm({
  locale,
  templates,
  action,
  fieldError,
  formError,
}: AddComponentFormProps) {
  const c = copy[locale];
  return (
    <form
      action={action}
      aria-label={c.title}
      className="grid gap-4 rounded-lg border border-border bg-surface p-4 md:grid-cols-2"
    >
      <p className="text-sm font-semibold text-fg md:col-span-2">{c.title}</p>
      <FormField
        id="component-name"
        name="name"
        label={c.name}
        maxLength={160}
        error={fieldError("name")}
      />
      <div className="flex flex-col gap-2">
        <Label htmlFor="component-template">{c.template}</Label>
        <select
          id="component-template"
          name="componentTemplateId"
          defaultValue=""
          className={selectClass}
        >
          <option value="">{c.noTemplate}</option>
          {templates.map((template) => (
            <option key={template.id} value={template.id}>
              {template.name}
              {template.defaultLifeYears ? ` · ${template.defaultLifeYears}` : ""}
            </option>
          ))}
        </select>
      </div>
      <FormField
        id="component-manufacturer"
        name="manufacturer"
        label={c.manufacturer}
        maxLength={120}
      />
      <FormField id="component-model" name="model" label={c.model} maxLength={120} />
      <FormField
        id="component-installed-on"
        name="installedOn"
        type="date"
        label={c.installedOn}
        error={fieldError("installedOn")}
      />
      <FormField
        id="component-life-years"
        name="expectedLifeYears"
        inputMode="decimal"
        label={c.lifeYears}
        hint={c.lifeHint}
        className="tabular-nums"
        error={fieldError("expectedLifeYears")}
      />
      <div className="flex flex-col gap-2">
        <Label htmlFor="component-life-source">{c.lifeSource}</Label>
        <select
          id="component-life-source"
          name="lifeSource"
          defaultValue=""
          className={selectClass}
        >
          <option value="">{c.noSource}</option>
          {LIFE_SOURCES.map((source) => (
            <option key={source} value={source}>
              {sourceLabel[source][locale]}
            </option>
          ))}
        </select>
      </div>
      {formError ? (
        <p role="alert" className="text-sm text-destructive md:col-span-2">
          {formError}
        </p>
      ) : null}
      <Button
        type="submit"
        className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90 md:col-span-2"
      >
        {c.submit}
      </Button>
    </form>
  );
}
