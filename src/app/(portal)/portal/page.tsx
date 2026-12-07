import Link from "next/link";
import { getLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireClient } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const copy = defineCopy({
  es: {
    title: "Sus equipos.",
    lead: "Estado y último mantenimiento de los equipos de cada sede.",
    reportFault: "Reportar falla",
    equipment: "Equipo",
    location: "Ubicación",
    status: "Estado",
    lastMaintenance: "Último mantenimiento",
    statuses: {
      operational: "Operativo",
      faulty: "Con falla",
      out_of_service: "Fuera de servicio",
    },
    noEquipment: "Todavía no hay equipos registrados para su empresa.",
    error: "No pudimos cargar sus equipos.",
    retry: "Reintentar",
    quotesTitle: "Cotizaciones por aprobar",
    quotesEmpty: "No tiene cotizaciones por aprobar.",
    receptionsTitle: "Trabajos por recibir",
    receptionsEmpty: "No tiene trabajos por recibir.",
    receive: "Recibir",
    none: "—",
  },
  en: {
    title: "Your equipment.",
    lead: "Status and last maintenance of the equipment at each site.",
    reportFault: "Report a fault",
    equipment: "Equipment",
    location: "Location",
    status: "Status",
    lastMaintenance: "Last maintenance",
    statuses: { operational: "Operational", faulty: "Faulty", out_of_service: "Out of service" },
    noEquipment: "There is no equipment registered for your company yet.",
    error: "We could not load your equipment.",
    retry: "Retry",
    quotesTitle: "Quotes awaiting approval",
    quotesEmpty: "You have no quotes awaiting approval.",
    receptionsTitle: "Work awaiting acceptance",
    receptionsEmpty: "You have no work awaiting acceptance.",
    receive: "Accept",
    none: "—",
  },
});

type Row = {
  id: string;
  internal_code: string;
  location_detail: string | null;
  status: "operational" | "faulty" | "out_of_service";
  last_maintenance_on: string | null;
  site_id: string;
  client_sites: { name: string } | null;
};

export default async function PortalPage() {
  const ctx = await requireClient("portal.view");
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];

  const supabase = await createSupabaseServerClient();
  const [{ data: client }, { data: rows, error }, { data: pending }] = await Promise.all([
    supabase
      .from("clients")
      .select("trade_name")
      .eq("id", ctx.profile.client_id ?? "")
      .maybeSingle(),
    supabase
      .from("equipment")
      .select(
        "id, internal_code, location_detail, status, last_maintenance_on, site_id, client_sites(name)",
      )
      .eq("client_id", ctx.profile.client_id ?? "")
      .eq("is_active", true)
      .order("internal_code"),
    ctx.can("work.accept")
      ? supabase
          .from("work_orders")
          .select("id, number, finished_at, client_sites(name)")
          .eq("client_id", ctx.profile.client_id ?? "")
          .eq("status", "pending_acceptance")
          .order("finished_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const bySite = new Map<string, { name: string; items: Row[] }>();
  for (const row of (rows ?? []) as Row[]) {
    const group = bySite.get(row.site_id) ?? { name: row.client_sites?.name ?? "", items: [] };
    group.items.push(row);
    bySite.set(row.site_id, group);
  }
  const sites = [...bySite.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
  const dateFormat = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted uppercase">
          {client?.trade_name}
        </p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
        {ctx.can("fault_reports.create") ? (
          <Link
            href="/portal/faults/new"
            className={buttonVariants({
              className: "h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90",
            })}
          >
            {c.reportFault}
          </Link>
        ) : null}
      </section>

      {error ? (
        <div className="flex flex-wrap items-center gap-4 rounded-lg border border-border bg-surface p-6">
          <p className="text-sm text-destructive">{c.error}</p>
          <Link href="/portal" className={buttonVariants({ variant: "outline" })}>
            {c.retry}
          </Link>
        </div>
      ) : sites.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
          {c.noEquipment}
        </p>
      ) : (
        sites.map((site) => (
          <section key={site.name} className="flex flex-col gap-3">
            <h2 className="text-lg font-bold text-fg">{site.name}</h2>
            <div className="overflow-x-auto rounded-lg border border-border bg-surface">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-fg-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold">{c.equipment}</th>
                    <th className="px-4 py-3 font-semibold">{c.location}</th>
                    <th className="px-4 py-3 font-semibold">{c.status}</th>
                    <th className="px-4 py-3 font-semibold">{c.lastMaintenance}</th>
                  </tr>
                </thead>
                <tbody>
                  {site.items.map((item) => (
                    <tr key={item.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-medium text-fg">{item.internal_code}</td>
                      <td className="px-4 py-3 text-fg">{item.location_detail ?? c.none}</td>
                      <td className="px-4 py-3">
                        <Badge variant="outline">{c.statuses[item.status]}</Badge>
                      </td>
                      <td className="px-4 py-3 tabular-nums text-fg">
                        {item.last_maintenance_on
                          ? dateFormat.format(new Date(`${item.last_maintenance_on}T00:00:00Z`))
                          : c.none}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-fg">{c.quotesTitle}</h2>
        <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
          {c.quotesEmpty}
        </p>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-fg">{c.receptionsTitle}</h2>
        {pending && pending.length > 0 ? (
          <ul aria-label={c.receptionsTitle} className="flex flex-col gap-2">
            {pending.map((order) => (
              <li key={order.id}>
                <Link
                  href={`/portal/receptions/${order.id}`}
                  className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface p-4 text-sm hover:bg-background"
                >
                  <span className="font-semibold tabular-nums text-fg">{order.number}</span>
                  <span className="text-fg-muted">{order.client_sites?.name ?? c.none}</span>
                  <span className="font-semibold text-link">{c.receive}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
            {c.receptionsEmpty}
          </p>
        )}
      </section>
    </div>
  );
}
