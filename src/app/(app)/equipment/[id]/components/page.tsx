import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { AddComponentForm } from "@/components/equipment/add-component-form";
import { ComponentCard } from "@/components/equipment/component-card";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { lifespanStatus } from "@/lib/lifespan/compute";
import type { Result } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { costaRicaToday } from "@/lib/validation/expenses";
import { addEquipmentComponent } from "@/server/components/actions";
import { replaceComponent } from "@/server/components/replace-actions";

const copy = defineCopy({
  es: {
    back: "Volver al equipo",
    eyebrow: "COMPONENTES",
    lead: "Vida útil de cada componente y su semáforo. Registre los reemplazos para reiniciar el conteo.",
    added: "Componente agregado.",
    replaced: "Reemplazo registrado.",
    failed: "No se pudo guardar. Revise los datos.",
    empty: "Este equipo todavía no tiene componentes.",
    error: "No pudimos cargar los componentes.",
    retry: "Reintentar",
  },
  en: {
    back: "Back to equipment",
    eyebrow: "COMPONENTS",
    lead: "Service life of each component and its traffic light. Record replacements to restart the count.",
    added: "Component added.",
    replaced: "Replacement recorded.",
    failed: "It could not be saved. Check the data.",
    empty: "This equipment has no components yet.",
    error: "We could not load the components.",
    retry: "Retry",
  },
});

const path = (equipmentId: string) => `/equipment/${equipmentId}/components`;

/** Vuelve a la página con ?saved=<form> o ?error=<código>&form=<form>&f.<campo>=<mensaje>. */
function back(equipmentId: string, form: string, result: Result<unknown>): never {
  if (result.ok) redirect(`${path(equipmentId)}?saved=${form}`);
  const query = new URLSearchParams({ error: result.error.code, form });
  for (const [field, message] of Object.entries(result.error.fields ?? {}))
    query.set(`f.${field}`, message);
  redirect(`${path(equipmentId)}?${query.toString()}`);
}

async function addAction(equipmentId: string, formData: FormData) {
  "use server";
  back(equipmentId, "add", await addEquipmentComponent(equipmentId, formData));
}

async function replaceAction(equipmentId: string, componentId: string, formData: FormData) {
  "use server";
  const text = (name: string) => String(formData.get(name) ?? "");
  back(
    equipmentId,
    componentId,
    await replaceComponent(componentId, text("replacedOn"), text("reason")),
  );
}

export default async function EquipmentComponentsPage({
  params,
  searchParams,
}: PageProps<"/equipment/[id]/components">) {
  const { id } = await params;
  const ctx = await requireInternal("equipment.view");
  if (!z.uuid().safeParse(id).success) notFound();
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const query = await searchParams;
  const param = (name: string) => [query[name]].flat()[0];
  const orgId = ctx.org?.id ?? "";
  const canEdit = ctx.can("equipment.edit");
  const today = costaRicaToday();

  const supabase = await createSupabaseServerClient();
  const { data: equipment } = await supabase
    .from("equipment")
    .select("id, internal_code, equipment_type_id")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!equipment) notFound();

  const [{ data: org }, { data: components, error }, { data: templates }] = await Promise.all([
    supabase
      .from("organizations")
      .select("lifespan_warn_pct, lifespan_critical_pct")
      .eq("id", orgId)
      .maybeSingle(),
    supabase
      .from("equipment_components")
      .select(
        "id, name, installed_on, expected_life_years, life_reference_date, cycle, component_replacements(id, replaced_on, reason, created_at)",
      )
      .eq("equipment_id", equipment.id)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("component_templates")
      .select("id, name, default_life_years")
      .eq("organization_id", orgId)
      .eq("equipment_type_id", equipment.equipment_type_id)
      .eq("is_active", true)
      .order("name"),
  ]);

  const form = param("form");
  const saved = param("saved");
  const fieldErrorFor = (formName: string) => (name: string) =>
    form === formName ? param(`f.${name}`) : undefined;

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <Link href={`/equipment/${equipment.id}`} className="text-sm text-link hover:underline">
          {c.back}
        </Link>
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">
          {equipment.internal_code}.
        </h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
        {saved ? (
          <p role="status" className="text-sm text-success">
            {saved === "add" ? c.added : c.replaced}
          </p>
        ) : null}
        {param("error") && form && form !== "add" ? (
          <p role="alert" className="text-sm text-destructive">
            {c.failed}
          </p>
        ) : null}
      </section>

      {error ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-6">
          <p role="alert" className="text-sm text-destructive">
            {c.error}
          </p>
          <Link
            href={path(equipment.id)}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-link"
          >
            {c.retry}
          </Link>
        </div>
      ) : !components || components.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
          {c.empty}
        </p>
      ) : (
        <ul className="flex flex-col gap-4">
          {components.map((component) => (
            <ComponentCard
              key={component.id}
              locale={locale}
              today={today}
              canEdit={canEdit}
              replaceAction={replaceAction.bind(null, equipment.id, component.id)}
              fieldError={fieldErrorFor(component.id)}
              component={{
                id: component.id,
                name: component.name,
                installedOn: component.installed_on,
                expectedLifeYears: component.expected_life_years,
                cycle: component.cycle,
                status: lifespanStatus({
                  installedOn: component.installed_on,
                  lifeReferenceDate: component.life_reference_date,
                  expectedLifeYears: component.expected_life_years,
                  today,
                  warnPct: org?.lifespan_warn_pct,
                  criticalPct: org?.lifespan_critical_pct,
                }),
                replacements: [...component.component_replacements]
                  .sort(
                    (a, b) =>
                      b.replaced_on.localeCompare(a.replaced_on) ||
                      b.created_at.localeCompare(a.created_at),
                  )
                  .map((r) => ({ id: r.id, replacedOn: r.replaced_on, reason: r.reason })),
              }}
            />
          ))}
        </ul>
      )}

      {canEdit ? (
        <AddComponentForm
          locale={locale}
          templates={(templates ?? []).map((t) => ({
            id: t.id,
            name: t.name,
            defaultLifeYears: t.default_life_years,
          }))}
          action={addAction.bind(null, equipment.id)}
          fieldError={fieldErrorFor("add")}
          formError={param("error") && form === "add" ? c.failed : undefined}
        />
      ) : null}
    </div>
  );
}
