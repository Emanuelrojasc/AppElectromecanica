import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { BillingSection } from "@/components/costs/billing-section";
import { CostSummary } from "@/components/costs/cost-summary";
import { LaborSection } from "@/components/costs/labor-section";
import { RatesSection } from "@/components/costs/rates-section";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import type { ErrorCode } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { COST_FIELD_MESSAGES } from "@/lib/validation/costs";
import { crToday } from "@/lib/validation/equipment";
import { billingAction, laborAction, rateAction } from "./form-actions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ERROR_CODES = new Set([
  "VALIDATION_FAILED",
  "NOT_FOUND",
  "FORBIDDEN",
  "CONFLICT",
  "INTERNAL",
]);

const copy = defineCopy({
  es: {
    back: "Volver a la orden",
    eyebrow: "COSTOS",
    lead: "Precio, costos y margen de la orden. Solo los ve quien tiene permiso de costos.",
    saved: {
      labor: "Horas registradas.",
      rate: "Tarifa guardada.",
      billing: "Facturación registrada.",
    },
  },
  en: {
    back: "Back to the order",
    eyebrow: "COSTS",
    lead: "Price, costs and margin of the order. Only users with the costs permission see them.",
    saved: { labor: "Hours recorded.", rate: "Rate saved.", billing: "Billing recorded." },
  },
});

type FormName = "labor" | "rate" | "billing";

/** Tarifa del snapshot: la relación llega como fila o como lista de una fila. */
function snapshotRate(
  value: { hourly_cost_at_time: number } | { hourly_cost_at_time: number }[] | null,
) {
  const row = Array.isArray(value) ? value[0] : value;
  return row?.hourly_cost_at_time ?? 0;
}

export default async function OrderCostsPage({
  params,
  searchParams,
}: PageProps<"/orders/[id]/costs">) {
  const ctx = await requireInternal("costs.view");
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const tErrors = await getTranslations("errors");
  const { id } = await params;
  const query = await searchParams;
  if (!UUID.test(id)) notFound();

  const supabase = await createSupabaseServerClient();
  const { data: order } = await supabase
    .from("work_orders")
    .select("id, number")
    .eq("id", id)
    .eq("organization_id", ctx.org?.id ?? "")
    .maybeSingle();
  if (!order) notFound();

  const [{ data: summary }, { data: labor }, { data: assignments }, { data: billing }] =
    await Promise.all([
      supabase
        .from("order_cost_summary")
        .select("parts_price, parts_cost, labor_cost")
        .eq("work_order_id", id)
        .maybeSingle(),
      supabase
        .from("work_order_labor")
        .select("id, user_id, hours, work_order_labor_costs(hourly_cost_at_time)")
        .eq("work_order_id", id)
        .eq("is_active", true)
        .order("created_at"),
      supabase
        .from("work_order_assignments")
        .select("user_id")
        .eq("work_order_id", id)
        .eq("is_active", true),
      supabase
        .from("billing_records")
        .select("id, amount, currency, external_invoice_ref, billed_on")
        .eq("work_order_id", id)
        .eq("is_active", true)
        .order("billed_on"),
    ]);
  const assignedIds = [...new Set((assignments ?? []).map((a) => a.user_id))];
  const userIds = [...new Set([...assignedIds, ...(labor ?? []).map((l) => l.user_id)])];
  const [{ data: people }, { data: rates }] = await Promise.all([
    userIds.length
      ? supabase.from("profiles").select("id, full_name").in("id", userIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
    assignedIds.length
      ? supabase
          .from("user_cost_rates")
          .select("user_id, hourly_cost, currency")
          .in("user_id", assignedIds)
      : Promise.resolve({
          data: [] as { user_id: string; hourly_cost: number; currency: string }[],
        }),
  ]);
  const nameOf = (userId: string) => people?.find((p) => p.id === userId)?.full_name ?? "";
  const rateOf = (userId: string) => rates?.find((r) => r.user_id === userId);

  const form = typeof query.form === "string" ? query.form : undefined;
  const fieldError = (target: FormName) => (name: string) => {
    const message = query[`f.${name}`];
    return form === target && typeof message === "string" && COST_FIELD_MESSAGES.has(message)
      ? message
      : undefined;
  };
  const errorText =
    typeof query.error === "string" && ERROR_CODES.has(query.error)
      ? tErrors(query.error as ErrorCode)
      : undefined;
  const saved =
    typeof query.saved === "string" && query.saved in c.saved
      ? c.saved[query.saved as FormName]
      : null;

  return (
    <div className="flex max-w-4xl flex-col gap-8">
      <section className="flex flex-col gap-3">
        <Link href={`/orders/${order.id}`} className="text-sm text-link hover:underline">
          {c.back}
        </Link>
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg tabular-nums lg:text-[2rem]">
          {order.number}
        </h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
        {saved ? (
          <p role="status" className="text-sm text-success-fg">
            {saved}
          </p>
        ) : null}
        {errorText ? (
          <p role="alert" className="text-sm text-destructive">
            {errorText}
          </p>
        ) : null}
      </section>

      <CostSummary
        locale={locale}
        currency="CRC"
        summary={{
          partsPrice: Number(summary?.parts_price ?? 0),
          partsCost: Number(summary?.parts_cost ?? 0),
          laborCost: Number(summary?.labor_cost ?? 0),
        }}
      />
      <LaborSection
        locale={locale}
        currency="CRC"
        rows={(labor ?? []).map((row) => ({
          id: row.id,
          name: nameOf(row.user_id),
          hours: Number(row.hours),
          rate: Number(snapshotRate(row.work_order_labor_costs)),
        }))}
        technicians={assignedIds.map((userId) => ({ id: userId, name: nameOf(userId) }))}
        canAdd={ctx.can("orders.assign")}
        action={laborAction.bind(null, id)}
        fieldError={fieldError("labor")}
      />
      <RatesSection
        locale={locale}
        rows={assignedIds.map((userId) => {
          const rate = rateOf(userId);
          return {
            userId,
            name: nameOf(userId),
            hourlyCost: rate ? Number(rate.hourly_cost) : null,
            currency: rate?.currency ?? "CRC",
          };
        })}
        action={rateAction.bind(null, id)}
        errorFor={(userId) =>
          query.rateUser === userId ? fieldError("rate")("hourlyCost") : undefined
        }
      />
      <BillingSection
        locale={locale}
        rows={(billing ?? []).map((row) => ({
          id: row.id,
          amount: Number(row.amount),
          currency: row.currency,
          reference: row.external_invoice_ref,
          billedOn: row.billed_on,
        }))}
        defaultBilledOn={crToday()}
        action={billingAction.bind(null, id)}
        fieldError={fieldError("billing")}
      />
    </div>
  );
}
