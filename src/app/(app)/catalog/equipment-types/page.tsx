import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { EquipmentTypeCard } from "@/components/catalog/equipment-type-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import type { ErrorCode, Result } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CATALOG_FIELD_MESSAGES } from "@/lib/validation/catalog";
import {
  createEquipmentType,
  linkControlPoint,
  unlinkControlPoint,
} from "@/server/catalog/actions";

const PATH = "/catalog/equipment-types";

const copy = defineCopy({
  es: {
    eyebrow: "CATÁLOGO",
    title: "Tipos de equipo.",
    lead: "Cada tipo define qué puntos de control se miden y cuáles son datos de placa.",
    newType: "Nuevo tipo de equipo",
    name: "Nombre",
    code: "Código",
    codeHint: "Minúsculas y guion bajo, por ejemplo tablero_electrico.",
    create: "Crear tipo",
    saved: "Cambios guardados.",
    duplicate: "Ya existe un tipo de equipo con ese código.",
    empty: "Todavía no hay tipos de equipo.",
  },
  en: {
    eyebrow: "CATALOG",
    title: "Equipment types.",
    lead: "Each type defines which control points are measured and which are nameplate data.",
    newType: "New equipment type",
    name: "Name",
    code: "Code",
    codeHint: "Lowercase and underscores, for example electrical_panel.",
    create: "Create type",
    saved: "Changes saved.",
    duplicate: "An equipment type with that code already exists.",
    empty: "There are no equipment types yet.",
  },
});

const ERROR_CODES = new Set(["VALIDATION_FAILED", "NOT_FOUND", "FORBIDDEN", "INTERNAL"]);

function back(result: Result<unknown>): never {
  if (result.ok) redirect(`${PATH}?saved=1`);
  const query = new URLSearchParams({ error: result.error.code });
  for (const [field, message] of Object.entries(result.error.fields ?? {})) {
    query.set(`f.${field}`, message);
  }
  redirect(`${PATH}?${query.toString()}`);
}

async function createAction(formData: FormData) {
  "use server";
  back(await createEquipmentType(formData));
}

async function linkAction(formData: FormData) {
  "use server";
  back(await linkControlPoint(formData));
}

async function unlinkAction(formData: FormData) {
  "use server";
  back(await unlinkControlPoint(String(formData.get("linkId") ?? "")));
}

export default async function EquipmentTypesPage({
  searchParams,
}: PageProps<"/catalog/equipment-types">) {
  const ctx = await requireInternal();
  const canEdit = ctx.can("templates.edit");
  const c = copy[resolveLocale(await getLocale())];
  const tErrors = await getTranslations("errors");
  const query = await searchParams;
  const orgId = ctx.org?.id ?? "";

  const supabase = await createSupabaseServerClient();
  const [{ data: types }, { data: points }, { data: links }] = await Promise.all([
    supabase
      .from("equipment_types")
      .select("id, name, code")
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("control_points")
      .select("id, name, unit")
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("equipment_type_control_points")
      .select("id, equipment_type_id, control_point_id, is_nameplate")
      .eq("organization_id", orgId)
      .eq("is_active", true),
  ]);
  const pointName = new Map(
    (points ?? []).map((p) => [p.id, p.unit ? `${p.name} (${p.unit})` : p.name]),
  );

  const fieldError = (name: string) => {
    const message = query[`f.${name}`];
    return typeof message === "string" && CATALOG_FIELD_MESSAGES.has(message) ? message : undefined;
  };
  const error = query.error;
  const errorText =
    error === "CONFLICT"
      ? c.duplicate
      : typeof error === "string" && ERROR_CODES.has(error)
        ? tErrors(error as ErrorCode)
        : undefined;

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
        {query.saved === "1" ? (
          <p role="status" className="text-sm text-success">
            {c.saved}
          </p>
        ) : null}
        {errorText ? (
          <p role="alert" className="text-sm text-destructive">
            {errorText}
          </p>
        ) : null}
      </section>

      {canEdit ? (
        <form
          action={createAction}
          aria-label={c.newType}
          className="flex max-w-3xl flex-col gap-4 rounded-lg border border-border bg-surface p-6"
        >
          <h2 className="text-lg font-bold text-fg">{c.newType}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {(["name", "code"] as const).map((name) => {
              const message = fieldError(name);
              const hint = name === "code" ? `${name}-hint` : undefined;
              return (
                <div key={name} className="flex flex-col gap-2">
                  <Label htmlFor={`type-${name}`}>{c[name]}</Label>
                  <Input
                    id={`type-${name}`}
                    name={name}
                    className="h-11"
                    aria-invalid={message ? true : undefined}
                    aria-describedby={
                      [hint, message ? `${name}-error` : undefined].filter(Boolean).join(" ") ||
                      undefined
                    }
                  />
                  {hint ? (
                    <p id={hint} className="text-sm text-fg-muted">
                      {c.codeHint}
                    </p>
                  ) : null}
                  {message ? (
                    <p id={`${name}-error`} className="text-sm text-destructive">
                      {message}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
          <Button
            type="submit"
            className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
          >
            {c.create}
          </Button>
        </form>
      ) : null}

      {!types || types.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
          {c.empty}
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {types.map((type) => {
            const typeLinks = (links ?? []).filter((link) => link.equipment_type_id === type.id);
            const linked = new Set(typeLinks.map((link) => link.control_point_id));
            return (
              <EquipmentTypeCard
                key={type.id}
                type={type}
                links={typeLinks.map((link) => ({
                  id: link.id,
                  label: pointName.get(link.control_point_id) ?? "",
                  isNameplate: link.is_nameplate,
                }))}
                available={(points ?? [])
                  .filter((point) => !linked.has(point.id))
                  .map((point) => ({ id: point.id, label: pointName.get(point.id) ?? "" }))}
                canEdit={canEdit}
                linkAction={linkAction}
                unlinkAction={unlinkAction}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
