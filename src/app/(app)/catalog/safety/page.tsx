import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import type { ErrorCode } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MAINTENANCE_KINDS, SAFETY_FIELD_MESSAGES } from "@/lib/validation/safety";
import { createProcedure } from "@/server/safety/actions";

const copy = defineCopy({
  es: {
    eyebrow: "CATÁLOGO",
    title: "Procedimientos de seguridad.",
    lead: "Una versión aprobada no se edita: cree una versión nueva y pida su aprobación.",
    newProcedure: "Nuevo procedimiento",
    name: "Nombre",
    equipmentType: "Tipo de equipo",
    allTypes: "Todos los tipos",
    kind: "Mantenimiento",
    kinds: { any: "Cualquiera", preventive: "Preventivo", corrective: "Correctivo" },
    create: "Crear borrador",
    procedure: "Procedimiento",
    latest: "Última versión",
    status: "Estado",
    statuses: { draft: "Borrador", approved: "Aprobada", retired: "Retirada" },
    example: "Ejemplo",
    empty: "Todavía no hay procedimientos.",
  },
  en: {
    eyebrow: "CATALOG",
    title: "Safety procedures.",
    lead: "An approved version is not edited: create a new version and request its approval.",
    newProcedure: "New procedure",
    name: "Name",
    equipmentType: "Equipment type",
    allTypes: "All types",
    kind: "Maintenance",
    kinds: { any: "Any", preventive: "Preventive", corrective: "Corrective" },
    create: "Create draft",
    procedure: "Procedure",
    latest: "Latest version",
    status: "Status",
    statuses: { draft: "Draft", approved: "Approved", retired: "Retired" },
    example: "Example",
    empty: "There are no procedures yet.",
  },
});

const ERROR_CODES = new Set(["VALIDATION_FAILED", "NOT_FOUND", "FORBIDDEN", "INTERNAL"]);

async function createAction(formData: FormData) {
  "use server";
  const result = await createProcedure(formData);
  if (result.ok) redirect(`/catalog/safety/${result.data.versionId}`);
  const query = new URLSearchParams({ error: result.error.code });
  for (const [field, message] of Object.entries(result.error.fields ?? {})) {
    query.set(`f.${field}`, message);
  }
  redirect(`/catalog/safety?${query.toString()}`);
}

export default async function SafetyPage({ searchParams }: PageProps<"/catalog/safety">) {
  const ctx = await requireInternal("templates.edit");
  const c = copy[resolveLocale(await getLocale())];
  const tErrors = await getTranslations("errors");
  const query = await searchParams;
  const orgId = ctx.org?.id ?? "";

  const supabase = await createSupabaseServerClient();
  const [{ data: procedures }, { data: types }] = await Promise.all([
    supabase
      .from("safety_procedure_templates")
      .select(
        "id, name, maintenance_kind, equipment_types(name), safety_procedure_versions(id, version, status, is_example, is_active)",
      )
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

  const rows = (procedures ?? []).flatMap((procedure) => {
    const latest = procedure.safety_procedure_versions
      .filter((v) => v.is_active)
      .sort((a, b) => b.version - a.version)[0];
    return latest ? [{ ...procedure, latest }] : [];
  });

  const nameError = query["f.name"];
  const fieldError =
    typeof nameError === "string" && SAFETY_FIELD_MESSAGES.has(nameError) ? nameError : undefined;
  const error = query.error;
  const errorText =
    typeof error === "string" && ERROR_CODES.has(error) ? tErrors(error as ErrorCode) : undefined;
  const selectClass = "h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg";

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
        aria-label={c.newProcedure}
        className="flex max-w-3xl flex-col gap-4 rounded-lg border border-border bg-surface p-6"
      >
        <h2 className="text-lg font-bold text-fg">{c.newProcedure}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="procedure-name">{c.name}</Label>
            <Input
              id="procedure-name"
              name="name"
              className="h-11"
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={fieldError ? "name-error" : undefined}
            />
            {fieldError ? (
              <p id="name-error" className="text-sm text-destructive">
                {fieldError}
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="procedure-type">{c.equipmentType}</Label>
            <select id="procedure-type" name="equipmentTypeId" className={selectClass}>
              <option value="">{c.allTypes}</option>
              {(types ?? []).map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="procedure-kind">{c.kind}</Label>
            <select id="procedure-kind" name="maintenanceKind" className={selectClass}>
              {MAINTENANCE_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {c.kinds[kind]}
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

      {rows.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
          {c.empty}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-fg-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">{c.procedure}</th>
                <th className="px-4 py-3 font-semibold">{c.equipmentType}</th>
                <th className="px-4 py-3 font-semibold">{c.kind}</th>
                <th className="px-4 py-3 font-semibold">{c.latest}</th>
                <th className="px-4 py-3 font-semibold">{c.status}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium">
                    <Link
                      href={`/catalog/safety/${row.latest.id}`}
                      className="text-link hover:underline"
                    >
                      {row.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-fg">{row.equipment_types?.name ?? c.allTypes}</td>
                  <td className="px-4 py-3 text-fg">{c.kinds[row.maintenance_kind]}</td>
                  <td className="px-4 py-3 tabular-nums text-fg">v{row.latest.version}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <Badge variant={row.latest.status === "approved" ? "secondary" : "outline"}>
                        {c.statuses[row.latest.status]}
                      </Badge>
                      {row.latest.is_example ? <Badge variant="outline">{c.example}</Badge> : null}
                    </div>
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
