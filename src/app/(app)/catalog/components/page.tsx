import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import type { ErrorCode, Result } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { COMPONENT_FIELD_MESSAGES } from "@/lib/validation/components";
import { createComponentTemplate, updateComponentTemplate } from "@/server/components/actions";

const PATH = "/catalog/components";

const copy = defineCopy({
  es: {
    eyebrow: "CATÁLOGO",
    title: "Plantillas de componentes.",
    lead: "Cada tipo de equipo define sus componentes y la vida útil por defecto, en años.",
    newTemplate: "Nueva plantilla de componente",
    name: "Nombre",
    equipmentType: "Tipo de equipo",
    lifeYears: "Vida útil (años)",
    create: "Crear plantilla",
    save: "Guardar",
    saved: "Cambios guardados.",
    noLife: "Sin vida útil definida",
    empty: "Todavía no hay plantillas de componentes.",
  },
  en: {
    eyebrow: "CATALOG",
    title: "Component templates.",
    lead: "Each equipment type defines its components and their default service life, in years.",
    newTemplate: "New component template",
    name: "Name",
    equipmentType: "Equipment type",
    lifeYears: "Service life (years)",
    create: "Create template",
    save: "Save",
    saved: "Changes saved.",
    noLife: "No service life defined",
    empty: "There are no component templates yet.",
  },
});

const ERROR_CODES = new Set([
  "VALIDATION_FAILED",
  "NOT_FOUND",
  "FORBIDDEN",
  "CONFLICT",
  "INTERNAL",
]);

/** Vuelve a la lista con el resultado en la URL: `?ok=1` o `?error=…&f.<campo>=…`. */
function redirectWith(result: Result<unknown>): never {
  if (result.ok) redirect(`${PATH}?ok=1`);
  const query = new URLSearchParams({ error: result.error.code });
  for (const [field, message] of Object.entries(result.error.fields ?? {})) {
    query.set(`f.${field}`, message);
  }
  redirect(`${PATH}?${query.toString()}`);
}

async function createAction(formData: FormData) {
  "use server";
  redirectWith(await createComponentTemplate(formData));
}

async function updateAction(formData: FormData) {
  "use server";
  redirectWith(await updateComponentTemplate(String(formData.get("id") ?? ""), formData));
}

export default async function ComponentsPage({ searchParams }: PageProps<"/catalog/components">) {
  const ctx = await requireInternal("templates.edit");
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const tErrors = await getTranslations("errors");
  const query = await searchParams;
  const orgId = ctx.org?.id ?? "";

  const supabase = await createSupabaseServerClient();
  const [{ data: templates }, { data: types }] = await Promise.all([
    supabase
      .from("component_templates")
      .select("id, name, default_life_years, equipment_type_id")
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("equipment_types")
      .select("id, name")
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .order("name"),
  ]);
  const groups = (types ?? [])
    .map((type) => ({
      ...type,
      templates: (templates ?? []).filter((t) => t.equipment_type_id === type.id),
    }))
    .filter((group) => group.templates.length > 0);

  const fieldError = (name: string) => {
    const message = query[`f.${name}`];
    return typeof message === "string" && COMPONENT_FIELD_MESSAGES.has(message)
      ? message
      : undefined;
  };
  const error = query.error;
  const errorText =
    typeof error === "string" && ERROR_CODES.has(error) ? tErrors(error as ErrorCode) : undefined;
  const invalid = (name: string) =>
    fieldError(name) ? { "aria-invalid": true as const, "aria-describedby": `${name}-error` } : {};
  const errorBelow = (name: string) =>
    fieldError(name) ? (
      <p id={`${name}-error`} className="text-sm text-destructive">
        {fieldError(name)}
      </p>
    ) : null;
  const years = new Intl.NumberFormat(locale === "en" ? "en-US" : "es-CR", {
    maximumFractionDigits: 2,
  });

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
        {errorText ? (
          <p role="alert" className="text-sm text-destructive">
            {errorText}
          </p>
        ) : null}
        {query.ok === "1" ? (
          <p role="status" className="text-sm text-success">
            {c.saved}
          </p>
        ) : null}
      </section>

      <form
        action={createAction}
        aria-label={c.newTemplate}
        className="flex max-w-3xl flex-col gap-4 rounded-lg border border-border bg-surface p-6"
      >
        <h2 className="text-lg font-bold text-fg">{c.newTemplate}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="component-name">{c.name}</Label>
            <Input id="component-name" name="name" className="h-11" {...invalid("name")} />
            {errorBelow("name")}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="component-type">{c.equipmentType}</Label>
            <select
              id="component-type"
              name="equipmentTypeId"
              className="h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg"
            >
              {(types ?? []).map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="component-life">{c.lifeYears}</Label>
            <Input
              id="component-life"
              name="defaultLifeYears"
              inputMode="decimal"
              className="h-11 tabular-nums"
              {...invalid("defaultLifeYears")}
            />
            {errorBelow("defaultLifeYears")}
          </div>
        </div>
        <Button
          type="submit"
          className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
        >
          {c.create}
        </Button>
      </form>

      {groups.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
          {c.empty}
        </p>
      ) : (
        groups.map((group) => (
          <section
            key={group.id}
            aria-labelledby={`group-${group.id}`}
            className="flex max-w-3xl flex-col gap-3"
          >
            <h2 id={`group-${group.id}`} className="text-lg font-bold text-fg">
              {group.name}
            </h2>
            <ul className="flex flex-col gap-3">
              {group.templates.map((template) => (
                <li key={template.id} className="rounded-lg border border-border bg-surface p-4">
                  <form
                    action={updateAction}
                    aria-label={template.name}
                    className="flex flex-wrap items-end gap-4"
                  >
                    <input type="hidden" name="id" value={template.id} />
                    <div className="flex min-w-48 flex-1 flex-col gap-2">
                      <Label htmlFor={`name-${template.id}`}>{c.name}</Label>
                      <Input
                        id={`name-${template.id}`}
                        name="name"
                        defaultValue={template.name}
                        className="h-11"
                      />
                    </div>
                    <div className="flex w-40 flex-col gap-2">
                      <Label htmlFor={`life-${template.id}`}>{c.lifeYears}</Label>
                      <Input
                        id={`life-${template.id}`}
                        name="defaultLifeYears"
                        inputMode="decimal"
                        defaultValue={
                          template.default_life_years === null
                            ? ""
                            : years.format(template.default_life_years)
                        }
                        placeholder={c.noLife}
                        className="h-11 tabular-nums"
                      />
                    </div>
                    <Button type="submit" variant="outline" className="h-11 px-6">
                      {c.save}
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
