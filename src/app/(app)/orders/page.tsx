import Link from "next/link";
import { getLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { type OrderStatus, statusLabel } from "@/lib/orders/state-machine";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ORDER_KINDS, ORDER_STATUSES } from "@/lib/validation/orders";

const copy = defineCopy({
  es: {
    eyebrow: "OPERACIÓN",
    title: "Órdenes de trabajo.",
    lead: "Cada orden es una visita: varios equipos de una sede, una cuadrilla y un líder.",
    newOrder: "Nueva orden",
    status: "Estado",
    kind: "Tipo",
    client: "Cliente",
    all: "Todos",
    filter: "Filtrar",
    number: "Número",
    site: "Sede",
    scheduled: "Programada para",
    priority: "Prioridad",
    kinds: { preventive: "Preventiva", corrective: "Correctiva" },
    priorities: { low: "Baja", medium: "Media", high: "Alta", urgent: "Urgente" },
    empty: "No hay órdenes con estos filtros.",
    none: "—",
  },
  en: {
    eyebrow: "OPERATIONS",
    title: "Work orders.",
    lead: "Each order is a visit: several pieces of equipment at one site, a crew and a lead.",
    newOrder: "New order",
    status: "Status",
    kind: "Type",
    client: "Client",
    all: "All",
    filter: "Filter",
    number: "Number",
    site: "Site",
    scheduled: "Scheduled for",
    priority: "Priority",
    kinds: { preventive: "Preventive", corrective: "Corrective" },
    priorities: { low: "Low", medium: "Medium", high: "High", urgent: "Urgent" },
    empty: "There are no orders with these filters.",
    none: "—",
  },
});

const pick = <T extends string>(value: unknown, allowed: readonly T[]): T | undefined =>
  typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;

export default async function OrdersPage({ searchParams }: PageProps<"/orders">) {
  const ctx = await requireInternal("orders.view_all");
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const query = await searchParams;
  const orgId = ctx.org?.id ?? "";
  const status = pick(query.status, ORDER_STATUSES);
  const kind = pick(query.kind, ORDER_KINDS);
  const clientId = typeof query.client === "string" ? query.client : "";

  const supabase = await createSupabaseServerClient();
  let orders = supabase
    .from("work_orders")
    .select(
      "id, number, kind, status, priority, scheduled_at, client_sites(name, clients(trade_name))",
    )
    .eq("organization_id", orgId)
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(100);
  if (status) orders = orders.eq("status", status);
  if (kind) orders = orders.eq("kind", kind);
  if (/^[0-9a-f-]{36}$/.test(clientId)) orders = orders.eq("client_id", clientId);

  const [{ data: rows }, { data: clients }] = await Promise.all([
    orders,
    supabase
      .from("clients")
      .select("id, trade_name")
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .order("trade_name"),
  ]);

  const dateFormat = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Costa_Rica",
  });
  const selectClass = "h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg";
  const canCreate = ctx.can("orders.create") || ctx.can("corrective.create");

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
        {canCreate ? (
          <Link
            href="/orders/new"
            className={buttonVariants({
              className: "h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90",
            })}
          >
            {c.newOrder}
          </Link>
        ) : null}
      </section>

      <form method="get" className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="filter-status">{c.status}</Label>
          <select
            id="filter-status"
            name="status"
            defaultValue={status ?? ""}
            className={selectClass}
          >
            <option value="">{c.all}</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel[s][locale]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="filter-kind">{c.kind}</Label>
          <select id="filter-kind" name="kind" defaultValue={kind ?? ""} className={selectClass}>
            <option value="">{c.all}</option>
            {ORDER_KINDS.map((k) => (
              <option key={k} value={k}>
                {c.kinds[k]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="filter-client">{c.client}</Label>
          <select id="filter-client" name="client" defaultValue={clientId} className={selectClass}>
            <option value="">{c.all}</option>
            {(clients ?? []).map((client) => (
              <option key={client.id} value={client.id}>
                {client.trade_name}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" variant="outline" className="h-11 px-6">
          {c.filter}
        </Button>
      </form>

      {(rows ?? []).length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
          {c.empty}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-fg-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">{c.number}</th>
                <th className="px-4 py-3 font-semibold">{c.kind}</th>
                <th className="px-4 py-3 font-semibold">{c.client}</th>
                <th className="px-4 py-3 font-semibold">{c.site}</th>
                <th className="px-4 py-3 font-semibold">{c.scheduled}</th>
                <th className="px-4 py-3 font-semibold">{c.priority}</th>
                <th className="px-4 py-3 font-semibold">{c.status}</th>
              </tr>
            </thead>
            <tbody>
              {(rows ?? []).map((order) => (
                <tr key={order.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium tabular-nums">
                    <Link href={`/orders/${order.id}`} className="text-link hover:underline">
                      {order.number}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-fg">{c.kinds[order.kind]}</td>
                  <td className="px-4 py-3 text-fg">{order.client_sites?.clients?.trade_name}</td>
                  <td className="px-4 py-3 text-fg">{order.client_sites?.name}</td>
                  <td className="px-4 py-3 tabular-nums text-fg">
                    {order.scheduled_at ? dateFormat.format(new Date(order.scheduled_at)) : c.none}
                  </td>
                  <td className="px-4 py-3 text-fg">{c.priorities[order.priority]}</td>
                  <td className="px-4 py-3">
                    <Badge variant="outline">
                      {statusLabel[order.status as OrderStatus][locale]}
                    </Badge>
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
