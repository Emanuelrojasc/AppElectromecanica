import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import type { ErrorCode } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CATALOG_FIELD_MESSAGES, CONTROL_DATA_TYPES } from "@/lib/validation/catalog";
import { createControlPoint } from "@/server/catalog/actions";

const PATH = "/catalog/control-points";

const copy = defineCopy({
  es: {
    eyebrow: "CATÁLOGO",
    title: "Puntos de control.",
    lead: "Lo que el técnico mide o verifica en cada equipo.",
    newPoint: "Nuevo punto de control",
    name: "Nombre",
    dataType: "Tipo de dato",
    unit: "Unidad",
    minValue: "Mínimo",
    maxValue: "Máximo",
    options: "Opciones",
    optionsHint: "Separe las opciones con comas, por ejemplo: Normal, Bajo, Alto.",
    range: "Rango",
    create: "Crear punto",
    saved: "Punto de control guardado.",
    empty: "Todavía no hay puntos de control.",
    number: "Número",
    boolean: "Sí / No",
    text: "Texto",
    option: "Opción",
    photo: "Foto",
  },
  en: {
    eyebrow: "CATALOG",
    title: "Control points.",
    lead: "What the technician measures or checks on each piece of equipment.",
    newPoint: "New control point",
    name: "Name",
    dataType: "Data type",
    unit: "Unit",
    minValue: "Minimum",
    maxValue: "Maximum",
    options: "Options",
    optionsHint: "Separate options with commas, for example: Normal, Low, High.",
    range: "Range",
    create: "Create point",
    saved: "Control point saved.",
    empty: "There are no control points yet.",
    number: "Number",
    boolean: "Yes / No",
    text: "Text",
    option: "Option",
    photo: "Photo",
  },
});

const ERROR_CODES = new Set(["VALIDATION_FAILED", "NOT_FOUND", "FORBIDDEN", "INTERNAL"]);
// Se muestran solo cuando el radio correspondiente está marcado (CSS :has, sin JavaScript).
const SHOW_IF_NUMBER = "hidden group-has-[input[value=number]:checked]/point:grid";
const SHOW_IF_OPTION = "hidden group-has-[input[value=option]:checked]/point:flex";

async function createAction(formData: FormData) {
  "use server";
  const result = await createControlPoint(formData);
  if (result.ok) redirect(`${PATH}?saved=1`);
  const query = new URLSearchParams({ error: result.error.code });
  for (const [field, message] of Object.entries(result.error.fields ?? {})) {
    query.set(`f.${field}`, message);
  }
  redirect(`${PATH}?${query.toString()}`);
}

function formatOptions(options: unknown): string {
  return Array.isArray(options) ? options.map(String).join(", ") : "";
}

export default async function ControlPointsPage({
  searchParams,
}: PageProps<"/catalog/control-points">) {
  const ctx = await requireInternal();
  const canEdit = ctx.can("templates.edit");
  const c = copy[resolveLocale(await getLocale())];
  const tErrors = await getTranslations("errors");
  const query = await searchParams;

  const supabase = await createSupabaseServerClient();
  const { data: points } = await supabase
    .from("control_points")
    .select("id, name, data_type, unit, min_value, max_value, options")
    .eq("organization_id", ctx.org?.id ?? "")
    .eq("is_active", true)
    .order("name");

  const fieldError = (name: string) => {
    const message = query[`f.${name}`];
    return typeof message === "string" && CATALOG_FIELD_MESSAGES.has(message) ? message : undefined;
  };
  const error = query.error;
  const errorText =
    typeof error === "string" && ERROR_CODES.has(error) ? tErrors(error as ErrorCode) : undefined;
  const field = (name: "name" | "unit" | "minValue" | "maxValue", inputMode?: "decimal") => {
    const message = fieldError(name);
    return (
      <div className="flex flex-col gap-2">
        <Label htmlFor={`point-${name}`}>{c[name]}</Label>
        <Input
          id={`point-${name}`}
          name={name}
          inputMode={inputMode}
          className="h-11"
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? `${name}-error` : undefined}
        />
        {message ? (
          <p id={`${name}-error`} className="text-sm text-destructive">
            {message}
          </p>
        ) : null}
      </div>
    );
  };
  const optionsError = fieldError("options");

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
          aria-label={c.newPoint}
          className="group/point flex max-w-3xl flex-col gap-4 rounded-lg border border-border bg-surface p-6"
        >
          <h2 className="text-lg font-bold text-fg">{c.newPoint}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {field("name")}
            {field("unit")}
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium text-fg">{c.dataType}</legend>
            <div className="flex flex-wrap gap-4">
              {CONTROL_DATA_TYPES.map((type) => (
                <div key={type} className="flex min-h-11 items-center gap-2">
                  <input
                    id={`type-${type}`}
                    name="dataType"
                    type="radio"
                    value={type}
                    defaultChecked={type === "number"}
                    className="size-4 accent-primary"
                  />
                  <Label htmlFor={`type-${type}`} className="font-normal">
                    {c[type]}
                  </Label>
                </div>
              ))}
            </div>
          </fieldset>
          <div className={`${SHOW_IF_NUMBER} gap-4 md:grid-cols-2`}>
            {field("minValue", "decimal")}
            {field("maxValue", "decimal")}
          </div>
          <div className={`${SHOW_IF_OPTION} flex-col gap-2`}>
            <Label htmlFor="point-options">{c.options}</Label>
            <Input
              id="point-options"
              name="options"
              className="h-11"
              aria-invalid={optionsError ? true : undefined}
              aria-describedby={optionsError ? "options-hint options-error" : "options-hint"}
            />
            <p id="options-hint" className="text-sm text-fg-muted">
              {c.optionsHint}
            </p>
            {optionsError ? (
              <p id="options-error" className="text-sm text-destructive">
                {optionsError}
              </p>
            ) : null}
          </div>
          <Button
            type="submit"
            className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
          >
            {c.create}
          </Button>
        </form>
      ) : null}

      {!points || points.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
          {c.empty}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-fg-muted">
              <tr>
                {[c.name, c.dataType, c.unit, c.range, c.options].map((label) => (
                  <th key={label} className="px-4 py-3 font-semibold">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium text-fg">{point.name}</td>
                  <td className="px-4 py-3 text-fg">{c[point.data_type]}</td>
                  <td className="px-4 py-3 text-fg">{point.unit ?? "—"}</td>
                  <td className="px-4 py-3 text-fg tabular-nums">
                    {point.data_type === "number"
                      ? `${point.min_value ?? "—"} – ${point.max_value ?? "—"}`
                      : "—"}
                  </td>
                  <td className="px-4 py-3 text-fg">
                    {point.data_type === "option" ? formatOptions(point.options) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
