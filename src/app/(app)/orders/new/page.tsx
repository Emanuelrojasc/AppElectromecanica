import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { CrewPicker } from "@/components/orders/crew-picker";
import { EquipmentPicker } from "@/components/orders/equipment-picker";
import { OrderFields } from "@/components/orders/order-fields";
import { ScopePicker } from "@/components/orders/scope-picker";
import { Button } from "@/components/ui/button";
import { resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { newOrderCopy } from "@/lib/orders/new-order-copy";
import type { ErrorCode } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ORDER_FIELD_MESSAGES, workOrderFormValues } from "@/lib/validation/orders";
import { createWorkOrder } from "@/server/orders/actions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ERROR_CODES = new Set(["VALIDATION_FAILED", "NOT_FOUND", "FORBIDDEN", "INTERNAL"]);
const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");

async function createAction(formData: FormData) {
  "use server";
  const input = workOrderFormValues(formData);
  const result = await createWorkOrder(input);
  if (result.ok) redirect(`/orders/${result.data.id}`);
  const query = new URLSearchParams({
    client: input.clientId,
    site: input.siteId,
    kind: String(input.kind),
    error: result.error.code,
  });
  if (input.faultReportId) query.set("fault", String(input.faultReportId));
  for (const [field, message] of Object.entries(result.error.fields ?? {})) {
    query.set(`f.${field}`, message);
  }
  redirect(`/orders/new?${query.toString()}`);
}

export default async function NewOrderPage({ searchParams }: PageProps<"/orders/new">) {
  const ctx = await requireInternal();
  const canPreventive = ctx.can("orders.create");
  if (!canPreventive && !ctx.can("corrective.create")) notFound();
  const locale = resolveLocale(await getLocale());
  const c = newOrderCopy[locale];
  const tErrors = await getTranslations("errors");
  const query = await searchParams;
  const orgId = ctx.org?.id ?? "";
  const supabase = await createSupabaseServerClient();

  // ?equipment=<id> preselecciona el equipo y deduce cliente y sede.
  const equipmentParam = one(query.equipment);
  let clientId = one(query.client);
  let siteId = one(query.site);
  if (UUID.test(equipmentParam) && (!clientId || !siteId)) {
    const { data } = await supabase
      .from("equipment")
      .select("client_id, site_id")
      .eq("id", equipmentParam)
      .eq("organization_id", orgId)
      .maybeSingle();
    if (data) ({ client_id: clientId, site_id: siteId } = data);
  }
  if (!UUID.test(clientId)) clientId = "";
  if (!UUID.test(siteId)) siteId = "";

  const [{ data: clients }, { data: sites }] = await Promise.all([
    supabase
      .from("clients")
      .select("id, trade_name")
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .order("trade_name"),
    clientId
      ? supabase
          .from("client_sites")
          .select("id, name")
          .eq("organization_id", orgId)
          .eq("client_id", clientId)
          .eq("is_active", true)
          .order("name")
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ]);
  const siteOk = (sites ?? []).some((site) => site.id === siteId);

  const [{ data: equipment }, { data: templates }, { data: members }] = siteOk
    ? await Promise.all([
        supabase
          .from("equipment")
          .select("id, internal_code, location_detail, equipment_type_id")
          .eq("organization_id", orgId)
          .eq("site_id", siteId)
          .eq("is_active", true)
          .order("internal_code"),
        supabase
          .from("maintenance_templates")
          .select("id, name, version, equipment_type_id")
          .eq("organization_id", orgId)
          .eq("status", "active")
          .eq("is_active", true)
          .order("name"),
        // RLS de profiles: solo personas que comparten organización con quien consulta.
        supabase
          .from("profiles")
          .select("id, full_name")
          .eq("user_type", "internal")
          .eq("is_active", true),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];

  const fieldError = (name: string) => {
    const message = query[`f.${name}`];
    return typeof message === "string" && ORDER_FIELD_MESSAGES.has(message) ? message : undefined;
  };
  const error = one(query.error);
  const errorText =
    error === "PRECONDITION_FAILED"
      ? c.noSafety
      : error === "CONFLICT"
        ? c.otherSite
        : ERROR_CODES.has(error)
          ? tErrors(error as ErrorCode)
          : undefined;
  const kind = query.kind === "corrective" || !canPreventive ? "corrective" : "preventive";
  const crew = (members ?? [])
    .map((m) => ({ id: m.id, name: m.full_name }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));

  return (
    <div className="flex max-w-3xl flex-col gap-8">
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

      <ScopePicker
        labels={c.scope}
        clients={clients ?? []}
        sites={sites ?? []}
        clientId={clientId}
        siteId={siteOk ? siteId : ""}
        kind={kind}
        faultReportId={one(query.fault)}
      />

      {siteOk ? (
        <form
          action={createAction}
          aria-label={c.title}
          className="flex flex-col gap-8 rounded-lg border border-border bg-surface p-6"
        >
          <input type="hidden" name="clientId" value={clientId} />
          <input type="hidden" name="siteId" value={siteId} />
          <input type="hidden" name="faultReportId" value={one(query.fault)} />
          <OrderFields
            labels={c.fields}
            kind={kind}
            canPreventive={canPreventive}
            canCorrective={ctx.can("corrective.create")}
            errors={{ reason: fieldError("reason"), scheduledAt: fieldError("scheduledAt") }}
          />
          <EquipmentPicker
            labels={c.equipment}
            equipment={(equipment ?? []).map((item) => ({
              id: item.id,
              label: item.location_detail
                ? `${item.internal_code} · ${item.location_detail}`
                : item.internal_code,
              templates: (templates ?? [])
                .filter((t) => t.equipment_type_id === item.equipment_type_id)
                .map((t) => ({ id: t.id, name: `${t.name} (v${t.version})` })),
            }))}
            preselected={UUID.test(equipmentParam) ? [equipmentParam] : []}
            error={fieldError("equipmentIds")}
          />
          {ctx.can("orders.assign") ? (
            <CrewPicker labels={c.crew} members={crew} error={fieldError("assignments")} />
          ) : null}
          <Button
            type="submit"
            className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
          >
            {c.submit}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
