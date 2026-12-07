import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { statusLabel } from "@/lib/orders/state-machine";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Versión mínima (paso 36): cabecera, equipos y cuadrilla. El paso 37 agrega checklist, seguridad,
// línea de tiempo y transiciones.
const copy = defineCopy({
  es: {
    back: "Volver a órdenes",
    eyebrow: "ORDEN DE TRABAJO",
    kinds: { preventive: "Preventiva", corrective: "Correctiva" },
    scheduled: "Programada para",
    equipment: "Equipos",
    crew: "Cuadrilla",
    lead: "Líder",
    noCrew: "Sin cuadrilla asignada.",
    none: "Sin fecha",
  },
  en: {
    back: "Back to orders",
    eyebrow: "WORK ORDER",
    kinds: { preventive: "Preventive", corrective: "Corrective" },
    scheduled: "Scheduled for",
    equipment: "Equipment",
    crew: "Crew",
    lead: "Lead",
    noCrew: "No crew assigned.",
    none: "No date",
  },
});

export default async function OrderPage({ params }: PageProps<"/orders/[id]">) {
  const { id } = await params;
  const ctx = await requireInternal();
  if (!z.uuid().safeParse(id).success) notFound();
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];

  const supabase = await createSupabaseServerClient();
  const { data: order } = await supabase
    .from("work_orders")
    .select("id, number, kind, status, scheduled_at, client_sites(name, clients(trade_name))")
    .eq("id", id)
    .eq("organization_id", ctx.org?.id ?? "")
    .eq("is_active", true)
    .maybeSingle();
  if (!order) notFound();

  const [{ data: equipment }, { data: crew }] = await Promise.all([
    supabase
      .from("work_order_equipment")
      .select("id, equipment(internal_code, location_detail)")
      .eq("work_order_id", id)
      .eq("is_active", true),
    supabase
      .from("work_order_assignments")
      .select("user_id, is_lead")
      .eq("work_order_id", id)
      .eq("is_active", true),
  ]);
  const crewIds = (crew ?? []).map((a) => a.user_id);
  const { data: people } = crewIds.length
    ? await supabase.from("profiles").select("id, full_name").in("id", crewIds)
    : { data: [] };
  const nameOf = (userId: string) => people?.find((p) => p.id === userId)?.full_name ?? "";
  const scheduled = order.scheduled_at
    ? new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "America/Costa_Rica",
      }).format(new Date(order.scheduled_at))
    : c.none;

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
          <Badge variant="outline">{statusLabel[order.status][locale]}</Badge>
          <span>
            {order.client_sites?.clients?.trade_name} · {order.client_sites?.name}
          </span>
          <span className="text-fg-muted">
            {c.scheduled} <span className="tabular-nums">{scheduled}</span>
          </span>
        </div>
      </section>

      <section aria-labelledby="equipment-heading" className="flex flex-col gap-3">
        <h2 id="equipment-heading" className="text-lg font-bold text-fg">
          {c.equipment}
        </h2>
        <ul className="flex flex-col gap-2">
          {(equipment ?? []).map((row) => (
            <li key={row.id} className="rounded-lg border border-border bg-surface px-4 py-3">
              <span className="font-medium text-fg">{row.equipment?.internal_code}</span>
              {row.equipment?.location_detail ? (
                <span className="text-fg-muted"> · {row.equipment.location_detail}</span>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="crew-heading" className="flex flex-col gap-3">
        <h2 id="crew-heading" className="text-lg font-bold text-fg">
          {c.crew}
        </h2>
        {(crew ?? []).length === 0 ? <p className="text-sm text-fg-muted">{c.noCrew}</p> : null}
        <ul className="flex flex-col gap-2">
          {(crew ?? []).map((a) => (
            <li
              key={a.user_id}
              className="flex items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3"
            >
              <span className="text-fg">{nameOf(a.user_id)}</span>
              {a.is_lead ? <Badge variant="secondary">{c.lead}</Badge> : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
