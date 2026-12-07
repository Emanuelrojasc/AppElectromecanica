import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { statusLabel } from "@/lib/orders/state-machine";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const copy = defineCopy({
  es: {
    back: "Volver al equipo",
    eyebrow: "HISTORIAL DEL EQUIPO",
    lead: "Órdenes de este equipo, de la más reciente a la más antigua.",
    order: "Orden",
    date: "Fecha",
    kind: "Tipo",
    status: "Estado",
    outOfRange: "Fuera de rango",
    report: "Informe",
    viewReport: "Ver informe",
    kinds: { preventive: "Preventiva", corrective: "Correctiva" },
    none: "—",
    empty: "Este equipo todavía no tiene órdenes.",
  },
  en: {
    back: "Back to equipment",
    eyebrow: "EQUIPMENT HISTORY",
    lead: "Orders for this equipment, most recent first.",
    order: "Order",
    date: "Date",
    kind: "Type",
    status: "Status",
    outOfRange: "Out of range",
    report: "Report",
    viewReport: "View report",
    kinds: { preventive: "Preventive", corrective: "Corrective" },
    none: "—",
    empty: "This equipment has no orders yet.",
  },
});

export default async function EquipmentHistoryPage({
  params,
}: PageProps<"/equipment/[id]/history">) {
  const { id } = await params;
  const ctx = await requireInternal("equipment.view");
  if (!z.uuid().safeParse(id).success) notFound();
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];

  const supabase = await createSupabaseServerClient();
  const { data: equipment } = await supabase
    .from("equipment")
    .select("id, internal_code, location_detail")
    .eq("id", id)
    .eq("organization_id", ctx.org?.id ?? "")
    .maybeSingle();
  if (!equipment) notFound();

  const { data: links } = await supabase
    .from("work_order_equipment")
    .select(
      "id, work_orders(id, number, kind, status, scheduled_at, finished_at, created_at, report_pdf_path)",
    )
    .eq("equipment_id", id)
    .eq("is_active", true);
  const woeIds = (links ?? []).map((l) => l.id);
  const { data: outOfRange } = woeIds.length
    ? await supabase
        .from("work_order_results")
        .select(
          "value_number, work_order_checklist_steps!inner(work_order_equipment_id, cp_name, cp_unit)",
        )
        .eq("is_out_of_range", true)
        .in("work_order_checklist_steps.work_order_equipment_id", woeIds)
    : { data: [] };

  const numberFormat = new Intl.NumberFormat(locale === "en" ? "en-US" : "es-CR");
  const dateFormat = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    dateStyle: "medium",
    timeZone: "America/Costa_Rica",
  });
  const rows = (links ?? [])
    .flatMap((link) => (link.work_orders ? [{ woeId: link.id, order: link.work_orders }] : []))
    .sort((a, b) => b.order.created_at.localeCompare(a.order.created_at));
  const measurementsOf = (woeId: string) =>
    (outOfRange ?? [])
      .filter((r) => r.work_order_checklist_steps.work_order_equipment_id === woeId)
      .map((r) => {
        const step = r.work_order_checklist_steps;
        const value = r.value_number === null ? "" : numberFormat.format(r.value_number);
        return `${step.cp_name}: ${value}${step.cp_unit ? ` ${step.cp_unit}` : ""}`;
      });

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <Link href={`/equipment/${equipment.id}`} className="text-sm text-link hover:underline">
          {c.back}
        </Link>
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">
          {equipment.internal_code}
          {equipment.location_detail ? ` · ${equipment.location_detail}` : ""}.
        </h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
      </section>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
          {c.empty}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-fg-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">{c.order}</th>
                <th className="px-4 py-3 font-semibold">{c.date}</th>
                <th className="px-4 py-3 font-semibold">{c.kind}</th>
                <th className="px-4 py-3 font-semibold">{c.status}</th>
                <th className="px-4 py-3 font-semibold">{c.outOfRange}</th>
                <th className="px-4 py-3 font-semibold">{c.report}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ woeId, order }) => {
                const measurements = measurementsOf(woeId);
                const date = order.finished_at ?? order.scheduled_at ?? order.created_at;
                return (
                  <tr key={woeId} className="border-b border-border last:border-0 align-top">
                    <td className="px-4 py-3 font-medium tabular-nums">
                      <Link href={`/orders/${order.id}`} className="text-link hover:underline">
                        {order.number}
                      </Link>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-fg">
                      {dateFormat.format(new Date(date))}
                    </td>
                    <td className="px-4 py-3 text-fg">{c.kinds[order.kind]}</td>
                    <td className="px-4 py-3">
                      <Badge variant="outline">{statusLabel[order.status][locale]}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      {measurements.length === 0 ? (
                        <span className="text-fg-muted">{c.none}</span>
                      ) : (
                        <ul className="flex flex-col gap-1 text-destructive tabular-nums">
                          {measurements.map((m) => (
                            <li key={m}>{m}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {order.report_pdf_path ? (
                        <a
                          href={`/api/v1/orders/${order.id}/report`}
                          className="text-link hover:underline"
                        >
                          {c.viewReport}
                        </a>
                      ) : (
                        <span className="text-fg-muted">{c.none}</span>
                      )}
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
