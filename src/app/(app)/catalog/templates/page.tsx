import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import type { ErrorCode } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { TEMPLATE_MESSAGES } from "@/lib/validation/catalog";
import { createTemplate } from "@/server/templates/actions";

const copy = defineCopy({
  es: {
    eyebrow: "CATÁLOGO",
    title: "Plantillas de checklist.",
    lead: "Una versión publicada no se edita: cree un borrador, cámbielo y publíquelo.",
    newTemplate: "Nueva plantilla",
    name: "Nombre",
    equipmentType: "Tipo de equipo",
    create: "Crear borrador",
    template: "Plantilla",
    active: "Versión activa",
    draft: "Borrador",
    none: "—",
    empty: "Todavía no hay plantillas.",
  },
  en: {
    eyebrow: "CATALOG",
    title: "Checklist templates.",
    lead: "A published version is not edited: create a draft, change it and publish it.",
    newTemplate: "New template",
    name: "Name",
    equipmentType: "Equipment type",
    create: "Create draft",
    template: "Template",
    active: "Active version",
    draft: "Draft",
    none: "—",
    empty: "There are no templates yet.",
  },
});

const ERROR_CODES = new Set(["VALIDATION_FAILED", "NOT_FOUND", "FORBIDDEN", "INTERNAL"]);
const FIELD_MESSAGES: ReadonlySet<string> = new Set(Object.values(TEMPLATE_MESSAGES));

async function createAction(formData: FormData) {
  "use server";
  const result = await createTemplate(formData);
  if (result.ok) redirect(`/catalog/templates/${result.data.id}`);
  const query = new URLSearchParams({ error: result.error.code });
  for (const [field, message] of Object.entries(result.error.fields ?? {})) {
    query.set(`f.${field}`, message);
  }
  redirect(`/catalog/templates?${query.toString()}`);
}

type Version = { id: string; version: number };
type Family = { name: string; active?: Version; draft?: Version };

export default async function TemplatesPage({ searchParams }: PageProps<"/catalog/templates">) {
  const ctx = await requireInternal("templates.edit");
  const c = copy[resolveLocale(await getLocale())];
  const tErrors = await getTranslations("errors");
  const query = await searchParams;
  const orgId = ctx.org?.id ?? "";

  const supabase = await createSupabaseServerClient();
  const [{ data: templates }, { data: types }] = await Promise.all([
    supabase
      .from("maintenance_templates")
      .select("id, family_id, name, version, status, equipment_type_id")
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .in("status", ["active", "draft"])
      .order("name"),
    supabase
      .from("equipment_types")
      .select("id, name")
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .order("name"),
  ]);

  // Tipo de equipo → familia → su versión activa y su borrador más reciente.
  const byType = new Map<string, Map<string, Family>>();
  for (const row of templates ?? []) {
    const families = byType.get(row.equipment_type_id) ?? new Map<string, Family>();
    const family = families.get(row.family_id) ?? { name: row.name };
    const version = { id: row.id, version: row.version };
    if (row.status === "active") family.active = version;
    else if (!family.draft || family.draft.version < row.version) family.draft = version;
    families.set(row.family_id, family);
    byType.set(row.equipment_type_id, families);
  }
  const groups = (types ?? []).filter((type) => byType.has(type.id));

  const fieldError = (name: string) => {
    const message = query[`f.${name}`];
    return typeof message === "string" && FIELD_MESSAGES.has(message) ? message : undefined;
  };
  const error = query.error;
  const errorText =
    typeof error === "string" && ERROR_CODES.has(error) ? tErrors(error as ErrorCode) : undefined;
  const versionLink = (version: Version | undefined) =>
    version ? (
      <Link href={`/catalog/templates/${version.id}`} className="text-link hover:underline">
        v{version.version}
      </Link>
    ) : (
      c.none
    );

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
      </section>

      <form
        action={createAction}
        aria-label={c.newTemplate}
        className="flex max-w-3xl flex-col gap-4 rounded-lg border border-border bg-surface p-6"
      >
        <h2 className="text-lg font-bold text-fg">{c.newTemplate}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="template-name">{c.name}</Label>
            <Input
              id="template-name"
              name="name"
              className="h-11"
              aria-invalid={fieldError("name") ? true : undefined}
              aria-describedby={fieldError("name") ? "name-error" : undefined}
            />
            {fieldError("name") ? (
              <p id="name-error" className="text-sm text-destructive">
                {fieldError("name")}
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="template-type">{c.equipmentType}</Label>
            <select
              id="template-type"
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
        groups.map((type) => (
          <section
            key={type.id}
            aria-labelledby={`group-${type.id}`}
            className="flex flex-col gap-3"
          >
            <h2 id={`group-${type.id}`} className="text-lg font-bold text-fg">
              {type.name}
            </h2>
            <div className="overflow-x-auto rounded-lg border border-border bg-surface">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-fg-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold">{c.template}</th>
                    <th className="px-4 py-3 font-semibold">{c.active}</th>
                    <th className="px-4 py-3 font-semibold">{c.draft}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...(byType.get(type.id)?.values() ?? [])].map((family) => (
                    <tr
                      key={family.active?.id ?? family.draft?.id}
                      className="border-b border-border last:border-0"
                    >
                      <td className="px-4 py-3 font-medium text-fg">{family.name}</td>
                      <td className="px-4 py-3 tabular-nums">{versionLink(family.active)}</td>
                      <td className="px-4 py-3 tabular-nums">{versionLink(family.draft)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))
      )}
    </div>
  );
}
