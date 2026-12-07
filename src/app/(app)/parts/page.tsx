import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PartForm, type PartFormValues } from "@/components/parts/part-form";
import { Button } from "@/components/ui/button";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import type { ErrorCode } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PART_FIELD_MESSAGES } from "@/lib/validation/parts";
import { deactivatePart, savePart } from "@/server/parts/actions";

const PATH = "/parts";
const ERROR_CODES = new Set([
  "VALIDATION_FAILED",
  "NOT_FOUND",
  "FORBIDDEN",
  "CONFLICT",
  "INTERNAL",
]);

const copy = defineCopy({
  es: {
    eyebrow: "CATÁLOGO",
    title: "Repuestos.",
    lead: "Catálogo de repuestos con precio de venta. El costo se guarda aparte y solo lo ve quien tiene permiso.",
    form: {
      newPart: "Nuevo repuesto",
      editPart: "Editar repuesto",
      code: "Código",
      name: "Nombre",
      unit: "Unidad",
      salePrice: "Precio de venta",
      currency: "Moneda",
      unitCost: "Costo unitario",
      unitCostHint: "Opcional. Las órdenes ya registradas conservan el costo anterior.",
      save: "Guardar repuesto",
      cancel: "Cancelar",
    },
    unitCost: "Costo unitario",
    actions: "Acciones",
    edit: "Editar",
    deactivate: "Desactivar",
    saved: "Repuesto guardado.",
    removed: "Repuesto desactivado.",
    empty: "Todavía no hay repuestos en el catálogo.",
    noCost: "Sin costo",
  },
  en: {
    eyebrow: "CATALOG",
    title: "Parts.",
    lead: "Parts catalog with sale price. The cost is stored separately and only users with permission see it.",
    form: {
      newPart: "New part",
      editPart: "Edit part",
      code: "Code",
      name: "Name",
      unit: "Unit",
      salePrice: "Sale price",
      currency: "Currency",
      unitCost: "Unit cost",
      unitCostHint: "Optional. Orders already recorded keep the previous cost.",
      save: "Save part",
      cancel: "Cancel",
    },
    unitCost: "Unit cost",
    actions: "Actions",
    edit: "Edit",
    deactivate: "Deactivate",
    saved: "Part saved.",
    removed: "Part deactivated.",
    empty: "There are no parts in the catalog yet.",
    noCost: "No cost",
  },
});

async function saveAction(formData: FormData) {
  "use server";
  const result = await savePart(formData);
  if (result.ok) redirect(`${PATH}?saved=1`);
  const query = new URLSearchParams({ error: result.error.code });
  const partId = String(formData.get("partId") ?? "");
  if (partId) query.set("edit", partId);
  for (const [field, message] of Object.entries(result.error.fields ?? {}))
    query.set(`f.${field}`, message);
  redirect(`${PATH}?${query.toString()}`);
}

async function deactivateAction(formData: FormData) {
  "use server";
  const result = await deactivatePart(String(formData.get("partId") ?? ""));
  redirect(result.ok ? `${PATH}?removed=1` : `${PATH}?error=${result.error.code}`);
}

export default async function PartsPage({ searchParams }: PageProps<"/parts">) {
  const ctx = await requireInternal("templates.edit");
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const tErrors = await getTranslations("errors");
  const query = await searchParams;
  const canSeeCost = ctx.can("costs.view") || ctx.can("parts.view_cost");

  const supabase = await createSupabaseServerClient();
  const [{ data: parts }, { data: costs }] = await Promise.all([
    supabase
      .from("parts")
      .select("id, code, name, unit, sale_price, currency")
      .eq("organization_id", ctx.org?.id ?? "")
      .eq("is_active", true)
      .order("code"),
    canSeeCost
      ? supabase
          .from("part_costs")
          .select("part_id, unit_cost")
          .eq("organization_id", ctx.org?.id ?? "")
      : Promise.resolve({ data: [] as { part_id: string; unit_cost: number }[] }),
  ]);
  const costByPart = new Map((costs ?? []).map((row) => [row.part_id, row.unit_cost]));
  const money = (amount: number, currency: string) =>
    new Intl.NumberFormat(locale === "en" ? "en-US" : "es-CR", {
      style: "currency",
      currency,
    }).format(amount);

  const editId = typeof query.edit === "string" ? query.edit : undefined;
  const editing = parts?.find((part) => part.id === editId);
  const values: PartFormValues | null = editing
    ? {
        id: editing.id,
        code: editing.code,
        name: editing.name,
        unit: editing.unit,
        salePrice: String(editing.sale_price),
        currency: editing.currency,
        unitCost: costByPart.has(editing.id) ? String(costByPart.get(editing.id)) : "",
      }
    : null;
  const fieldError = (name: string) => {
    const message = query[`f.${name}`];
    return typeof message === "string" && PART_FIELD_MESSAGES.has(message) ? message : undefined;
  };
  const errorText =
    typeof query.error === "string" && ERROR_CODES.has(query.error)
      ? tErrors(query.error as ErrorCode)
      : undefined;
  const th = "px-4 py-3 font-semibold";

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
        {query.saved === "1" || query.removed === "1" ? (
          <p role="status" className="text-sm text-success-fg">
            {query.saved === "1" ? c.saved : c.removed}
          </p>
        ) : null}
        {errorText ? (
          <p role="alert" className="text-sm text-destructive">
            {errorText}
          </p>
        ) : null}
      </section>

      <PartForm
        key={values?.id ?? "new"}
        action={saveAction}
        copy={c.form}
        values={values}
        canEditCost={ctx.can("costs.view")}
        fieldError={fieldError}
        cancelHref={PATH}
      />

      {!parts || parts.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
          {c.empty}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-fg-muted">
              <tr>
                <th className={th}>{c.form.code}</th>
                <th className={th}>{c.form.name}</th>
                <th className={th}>{c.form.unit}</th>
                <th className={`${th} text-right`}>{c.form.salePrice}</th>
                <th className={th}>{c.form.currency}</th>
                {canSeeCost ? <th className={`${th} text-right`}>{c.unitCost}</th> : null}
                <th className={th}>
                  <span className="sr-only">{c.actions}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {parts.map((part) => {
                const cost = costByPart.get(part.id);
                return (
                  <tr key={part.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-medium text-fg">{part.code}</td>
                    <td className="px-4 py-3 text-fg">{part.name}</td>
                    <td className="px-4 py-3 text-fg">{part.unit}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-fg">
                      {money(part.sale_price, part.currency)}
                    </td>
                    <td className="px-4 py-3 text-fg">{part.currency}</td>
                    {canSeeCost ? (
                      <td className="px-4 py-3 text-right tabular-nums text-fg">
                        {cost === undefined ? c.noCost : money(cost, part.currency)}
                      </td>
                    ) : null}
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <Link
                          href={`${PATH}?edit=${part.id}`}
                          aria-label={`${c.edit} ${part.code}`}
                          className="inline-flex h-11 items-center rounded-lg border border-border px-4 text-sm font-semibold text-link"
                        >
                          {c.edit}
                        </Link>
                        <form action={deactivateAction}>
                          <input type="hidden" name="partId" value={part.id} />
                          <Button
                            type="submit"
                            variant="outline"
                            className="h-11 px-4"
                            aria-label={`${c.deactivate} ${part.code}`}
                          >
                            {c.deactivate}
                          </Button>
                        </form>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
