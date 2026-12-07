import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { OrderChecklist } from "@/components/orders/order-checklist";
import { OrderSafety } from "@/components/orders/order-safety";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { TransitionActions } from "@/components/orders/transition-actions";
import { Badge } from "@/components/ui/badge";
import { resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { orderDetailCopy } from "@/lib/orders/order-detail-copy";
import { allowedTransitions, statusLabel } from "@/lib/orders/state-machine";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { transitionOrder } from "@/server/orders/actions";

export default async function OrderPage({ params }: PageProps<"/orders/[id]">) {
  const { id } = await params;
  const ctx = await requireInternal();
  if (!z.uuid().safeParse(id).success) notFound();
  const locale = resolveLocale(await getLocale());
  const c = orderDetailCopy[locale];

  // RLS decide la visibilidad (orders.view_all o técnico asignado); invisible → 404.
  const supabase = await createSupabaseServerClient();
  const { data: order } = await supabase
    .from("work_orders")
    .select(
      "id, number, kind, status, priority, reason, cancel_reason, scheduled_at, started_at, finished_at, client_sites(name, clients(trade_name))",
    )
    .eq("id", id)
    .eq("organization_id", ctx.org?.id ?? "")
    .eq("is_active", true)
    .maybeSingle();
  if (!order) notFound();

  const [equipment, steps, results, safety, safetyResults, crew, history] = await Promise.all([
    supabase
      .from("work_order_equipment")
      .select("id, equipment(internal_code, location_detail)")
      .eq("work_order_id", id)
      .eq("is_active", true),
    supabase
      .from("work_order_checklist_steps")
      .select("id, work_order_equipment_id, position, cp_name, cp_unit, instruction, is_required")
      .eq("work_order_id", id)
      .order("position"),
    supabase
      .from("work_order_results")
      .select("step_id, value_number, value_text, value_boolean, is_out_of_range")
      .eq("work_order_id", id),
    supabase
      .from("work_order_safety_steps")
      .select("id, position, instruction, is_critical")
      .eq("work_order_id", id)
      .order("position"),
    supabase
      .from("work_order_safety_results")
      .select("safety_step_id, response")
      .eq("work_order_id", id),
    supabase
      .from("work_order_assignments")
      .select("user_id, is_lead")
      .eq("work_order_id", id)
      .eq("is_active", true),
    supabase
      .from("work_order_status_history")
      .select("id, from_status, to_status, note, created_at")
      .eq("work_order_id", id)
      .order("created_at"),
  ]);
  const crewIds = (crew.data ?? []).map((a) => a.user_id);
  const { data: people } = crewIds.length
    ? await supabase.from("profiles").select("id, full_name").in("id", crewIds)
    : { data: [] };

  const dateTime = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Costa_Rica",
  });
  const formatDate = (value: string | null) =>
    value ? dateTime.format(new Date(value)) : c.noDate;
  const label = (status: keyof typeof statusLabel) => statusLabel[status][locale];
  const resultByStep = new Map((results.data ?? []).map((r) => [r.step_id, r]));
  const responseByStep = new Map(
    (safetyResults.data ?? []).map((r) => [r.safety_step_id, r.response]),
  );
  const nameOf = (userId: string) => people?.find((p) => p.id === userId)?.full_name ?? "";

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <section className="flex flex-col gap-3">
        <Link href="/orders" className="text-sm text-link hover:underline">
          {c.back}
        </Link>
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">
          {c.eyebrow} · {c.kinds[order.kind]}
        </p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg tabular-nums lg:text-[2rem]">
          {order.number}
        </h1>
        <div className="flex flex-wrap items-center gap-4 text-sm text-fg">
          <Badge variant="outline" aria-label={label(order.status)}>
            {label(order.status)}
          </Badge>
          <span>
            {c.priority}: {c.priorities[order.priority]}
          </span>
          <span>
            {order.client_sites?.clients?.trade_name} · {order.client_sites?.name}
          </span>
          {ctx.can("costs.view") ? (
            <Link
              href={`/orders/${order.id}/costs`}
              className="font-semibold text-link hover:underline"
            >
              {c.costs}
            </Link>
          ) : null}
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-3">
          {[
            [c.scheduled, order.scheduled_at],
            [c.started, order.started_at],
            [c.finished, order.finished_at],
          ].map(([term, value]) => (
            <div key={term} className="flex flex-col">
              <dt className="text-fg-muted">{term}</dt>
              <dd className="text-fg tabular-nums">{formatDate(value)}</dd>
            </div>
          ))}
        </dl>
        {order.reason ? (
          <p className="text-sm text-fg">
            <span className="text-fg-muted">{c.reason}:</span> {order.reason}
          </p>
        ) : null}
        {order.cancel_reason ? (
          <p className="text-sm text-fg">
            <span className="text-fg-muted">{c.cancelReason}:</span> {order.cancel_reason}
          </p>
        ) : null}
        <TransitionActions
          orderId={order.id}
          allowed={allowedTransitions(order.status, ctx.can)}
          labels={c.transitions}
          action={transitionOrder}
        />
      </section>

      <section aria-labelledby="crew-heading" className="flex flex-col gap-3">
        <h2 id="crew-heading" className="text-lg font-bold text-fg">
          {c.crew}
        </h2>
        {crewIds.length === 0 ? <p className="text-sm text-fg-muted">{c.noCrew}</p> : null}
        <ul className="flex flex-wrap gap-2">
          {(crew.data ?? []).map((a) => (
            <li
              key={a.user_id}
              className="flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2"
            >
              <span className="text-sm text-fg">{nameOf(a.user_id)}</span>
              {a.is_lead ? <Badge variant="secondary">{c.lead}</Badge> : null}
            </li>
          ))}
        </ul>
      </section>

      <OrderChecklist
        labels={c.checklist}
        numberFormat={new Intl.NumberFormat(locale === "en" ? "en-US" : "es-CR")}
        equipment={(equipment.data ?? []).map((row) => ({
          id: row.id,
          label: row.equipment?.location_detail
            ? `${row.equipment.internal_code} · ${row.equipment.location_detail}`
            : (row.equipment?.internal_code ?? ""),
          steps: (steps.data ?? [])
            .filter((s) => s.work_order_equipment_id === row.id)
            .map((s) => {
              const r = resultByStep.get(s.id);
              return {
                id: s.id,
                position: s.position,
                name: s.cp_name,
                unit: s.cp_unit,
                instruction: s.instruction,
                isRequired: s.is_required,
                result: r
                  ? {
                      number: r.value_number,
                      text: r.value_text,
                      boolean: r.value_boolean,
                      outOfRange: r.is_out_of_range,
                    }
                  : null,
              };
            }),
        }))}
      />

      <OrderSafety
        labels={c.safety}
        steps={(safety.data ?? []).map((s) => ({
          id: s.id,
          position: s.position,
          instruction: s.instruction,
          isCritical: s.is_critical,
          response: responseByStep.get(s.id) ?? null,
        }))}
      />

      <OrderTimeline
        labels={c.timeline}
        entries={(history.data ?? []).map((h) => ({
          id: h.id,
          change: h.from_status
            ? `${label(h.from_status)} → ${label(h.to_status)}`
            : label(h.to_status),
          date: formatDate(h.created_at),
          note: h.note,
        }))}
      />
    </div>
  );
}
