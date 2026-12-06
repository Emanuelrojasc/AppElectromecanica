import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import type { ErrorCode } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { updateOrganizationSettings } from "@/server/platform/actions";

const copy = defineCopy({
  es: {
    eyebrow: "CONFIGURACIÓN",
    title: "Organización.",
    lead: "Ajuste los valores que usa su organización en órdenes, preventivos y avisos.",
    taxRate: "IVA (%)",
    gpsPolicy: "Política de GPS en fotos",
    required: "Obligatoria",
    optional: "Opcional",
    preventiveLookaheadDays: "Días de anticipación de preventivos",
    lifespanWarnPct: "Vida útil: advertencia (%)",
    lifespanCriticalPct: "Vida útil: crítico (%)",
    complaintTargetHours: "Meta de atención de reclamos (horas)",
    notifyManagementOnFaultReport: "Avisar a la jefatura de cada reporte de falla",
    allowExampleProcedures: "Permitir procedimientos de ejemplo",
    save: "Guardar cambios",
    saved: "Cambios guardados.",
    forbiddenColumn: "No tiene permiso para cambiar ese dato.",
  },
  en: {
    eyebrow: "SETTINGS",
    title: "Organization.",
    lead: "Adjust the values your organization uses for orders, preventives and notices.",
    taxRate: "VAT (%)",
    gpsPolicy: "GPS policy for photos",
    required: "Required",
    optional: "Optional",
    preventiveLookaheadDays: "Preventive look-ahead days",
    lifespanWarnPct: "Lifespan: warning (%)",
    lifespanCriticalPct: "Lifespan: critical (%)",
    complaintTargetHours: "Complaint response target (hours)",
    notifyManagementOnFaultReport: "Notify management of every fault report",
    allowExampleProcedures: "Allow example procedures",
    save: "Save changes",
    saved: "Changes saved.",
    forbiddenColumn: "You do not have permission to change that data.",
  },
});

async function saveAction(formData: FormData) {
  "use server";
  const result = await updateOrganizationSettings(formData);
  redirect(
    result.ok
      ? "/settings/organization?saved=1"
      : `/settings/organization?error=${result.error.code}`,
  );
}

const ERROR_CODES = new Set(["VALIDATION_FAILED", "NOT_FOUND", "FORBIDDEN", "INTERNAL"]);

const NUMBER_FIELDS = [
  { name: "taxRate", column: "tax_rate", min: 0, max: 100, step: "0.01" },
  { name: "lifespanWarnPct", column: "lifespan_warn_pct", min: 1, max: 99, step: "1" },
  { name: "lifespanCriticalPct", column: "lifespan_critical_pct", min: 2, max: 100, step: "1" },
  { name: "complaintTargetHours", column: "complaint_target_hours", min: 1, max: 10000, step: "1" },
] as const;

export default async function OrganizationSettingsPage({
  searchParams,
}: PageProps<"/settings/organization">) {
  const ctx = await requireInternal();
  const full = ctx.can("org.settings");
  if (!ctx.org || (!full && !ctx.can("preventive.settings"))) notFound();

  const c = copy[resolveLocale(await getLocale())];
  const tErrors = await getTranslations("errors");
  const { saved, error } = await searchParams;

  const supabase = await createSupabaseServerClient();
  const { data: org } = await supabase
    .from("organizations")
    .select(
      "tax_rate, gps_policy, preventive_lookahead_days, lifespan_warn_pct, lifespan_critical_pct, complaint_target_hours, notify_management_on_fault_report, allow_example_procedures",
    )
    .eq("id", ctx.org.id)
    .single();
  if (!org) notFound();

  // Solo códigos conocidos: nunca se muestra texto que venga en la URL.
  const errorText =
    error === "CONFLICT"
      ? c.forbiddenColumn
      : typeof error === "string" && ERROR_CODES.has(error)
        ? tErrors(error as ErrorCode)
        : undefined;

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
      </section>

      <form
        action={saveAction}
        className="flex max-w-2xl flex-col gap-6 rounded-lg border border-border bg-surface p-6"
      >
        {saved === "1" ? (
          <p role="status" className="text-sm text-success">
            {c.saved}
          </p>
        ) : null}
        {errorText ? (
          <p role="alert" className="text-sm text-destructive">
            {errorText}
          </p>
        ) : null}

        <div className="flex max-w-xs flex-col gap-2">
          <Label htmlFor="preventiveLookaheadDays">{c.preventiveLookaheadDays}</Label>
          <Input
            id="preventiveLookaheadDays"
            name="preventiveLookaheadDays"
            type="number"
            min={0}
            max={365}
            step={1}
            required
            defaultValue={org.preventive_lookahead_days}
            className="h-11 tabular-nums"
          />
        </div>

        {full ? (
          <>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium text-fg">{c.gpsPolicy}</legend>
              {(["required", "optional"] as const).map((policy) => (
                <label key={policy} className="flex min-h-11 items-center gap-3 text-sm text-fg">
                  <input
                    type="radio"
                    name="gpsPolicy"
                    value={policy}
                    defaultChecked={org.gps_policy === policy}
                    className="size-4 accent-primary"
                  />
                  {c[policy]}
                </label>
              ))}
            </fieldset>

            <div className="grid gap-4 md:grid-cols-2">
              {NUMBER_FIELDS.map((field) => (
                <div key={field.name} className="flex flex-col gap-2">
                  <Label htmlFor={field.name}>{c[field.name]}</Label>
                  <Input
                    id={field.name}
                    name={field.name}
                    type="number"
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    required
                    defaultValue={Number(org[field.column])}
                    className="h-11 tabular-nums"
                  />
                </div>
              ))}
            </div>

            {(["notifyManagementOnFaultReport", "allowExampleProcedures"] as const).map((name) => (
              <div key={name} className="flex min-h-11 items-center gap-3">
                <Checkbox
                  id={name}
                  name={name}
                  defaultChecked={
                    name === "notifyManagementOnFaultReport"
                      ? org.notify_management_on_fault_report
                      : org.allow_example_procedures
                  }
                />
                <Label htmlFor={name}>{c[name]}</Label>
              </div>
            ))}
          </>
        ) : null}

        <Button
          type="submit"
          className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
        >
          {c.save}
        </Button>
      </form>
    </div>
  );
}
