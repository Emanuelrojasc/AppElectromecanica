import Link from "next/link";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { EQUIPMENT_STATUSES, type EquipmentStatus } from "@/lib/validation/equipment";

const PAGE_SIZE = 25;
const FILTERS = ["client", "site", "type", "status"] as const;
type Filter = (typeof FILTERS)[number];

const copy = defineCopy({
  es: {
    eyebrow: "EQUIPOS",
    title: "Equipos.",
    lead: "Filtre por cliente, sede, tipo o estado.",
    client: "Cliente",
    site: "Sede",
    type: "Tipo",
    status: "Estado",
    all: "Todos",
    filter: "Filtrar",
    newEquipment: "Nuevo equipo",
    code: "Código interno",
    lastMaintenance: "Último mantenimiento",
    empty: "No hay equipos que coincidan.",
    previous: "Anterior",
    next: "Siguiente",
    page: "Página",
    operational: "Operativo",
    faulty: "Con falla",
    out_of_service: "Fuera de servicio",
  },
  en: {
    eyebrow: "EQUIPMENT",
    title: "Equipment.",
    lead: "Filter by client, site, type or status.",
    client: "Client",
    site: "Site",
    type: "Type",
    status: "Status",
    all: "All",
    filter: "Filter",
    newEquipment: "New equipment",
    code: "Internal code",
    lastMaintenance: "Last maintenance",
    empty: "No equipment matches.",
    previous: "Previous",
    next: "Next",
    page: "Page",
    operational: "Operational",
    faulty: "Faulty",
    out_of_service: "Out of service",
  },
});

const STATUS_VARIANT: Record<EquipmentStatus, "secondary" | "destructive" | "outline"> = {
  operational: "secondary",
  faulty: "destructive",
  out_of_service: "outline",
};

const isUuid = (value: unknown): value is string =>
  typeof value === "string" && z.uuid().safeParse(value).success;

export default async function EquipmentPage({ searchParams }: PageProps<"/equipment">) {
  const ctx = await requireInternal("equipment.view");
  const c = copy[resolveLocale(await getLocale())];
  const params = await searchParams;
  const selected: Partial<Record<Filter, string>> = {};
  for (const key of ["client", "site", "type"] as const) {
    if (isUuid(params[key])) selected[key] = params[key];
  }
  const status = EQUIPMENT_STATUSES.find((value) => value === params.status);
  if (status) selected.status = status;
  const page = Math.max(1, Number.parseInt(String(params.page ?? "1"), 10) || 1);
  const from = (page - 1) * PAGE_SIZE;
  const orgId = ctx.org?.id ?? "";

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("equipment")
    .select(
      "id, internal_code, status, last_maintenance_on, client_id, client_sites(name), equipment_types(name)",
      { count: "exact" },
    )
    .eq("organization_id", orgId)
    .eq("is_active", true)
    .order("internal_code")
    .range(from, from + PAGE_SIZE - 1);
  if (selected.client) query = query.eq("client_id", selected.client);
  if (selected.site) query = query.eq("site_id", selected.site);
  if (selected.type) query = query.eq("equipment_type_id", selected.type);
  if (status) query = query.eq("status", status);

  const [{ data: equipment, count }, { data: clients }, { data: sites }, { data: types }] =
    await Promise.all([
      query,
      supabase
        .from("clients")
        .select("id, trade_name")
        .eq("organization_id", orgId)
        .eq("is_active", true)
        .order("trade_name"),
      supabase
        .from("client_sites")
        .select("id, name")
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
  const clientName = new Map((clients ?? []).map((client) => [client.id, client.trade_name]));
  const options: Record<Filter, { value: string; label: string }[]> = {
    client: (clients ?? []).map((row) => ({ value: row.id, label: row.trade_name })),
    site: (sites ?? []).map((row) => ({ value: row.id, label: row.name })),
    type: (types ?? []).map((row) => ({ value: row.id, label: row.name })),
    status: EQUIPMENT_STATUSES.map((value) => ({ value, label: c[value] })),
  };
  const lastPage = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const pageHref = (target: number) => {
    const query = new URLSearchParams(selected as Record<string, string>);
    if (target > 1) query.set("page", String(target));
    return `/equipment?${query.toString()}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
      </section>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <form action="/equipment" method="get" className="flex flex-wrap items-end gap-2">
          {FILTERS.map((key) => (
            <div key={key} className="flex flex-col gap-2">
              <Label htmlFor={`filter-${key}`}>{c[key]}</Label>
              <select
                id={`filter-${key}`}
                name={key}
                defaultValue={selected[key] ?? ""}
                className="h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg"
              >
                <option value="">{c.all}</option>
                {options[key].map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <Button type="submit" variant="outline" className="h-11">
            {c.filter}
          </Button>
        </form>
        {ctx.can("equipment.edit") ? (
          <Link
            href="/equipment/new"
            className={buttonVariants({
              className: "h-11 bg-cta px-6 text-cta-foreground hover:bg-cta/90",
            })}
          >
            {c.newEquipment}
          </Link>
        ) : null}
      </div>

      {!equipment || equipment.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
          {c.empty}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-fg-muted">
              <tr>
                {[c.code, c.type, c.client, c.site, c.status, c.lastMaintenance].map((label) => (
                  <th key={label} className="px-4 py-3 font-semibold">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {equipment.map((row) => (
                <tr key={row.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <Link
                      href={`/equipment/${row.id}`}
                      className="font-medium text-link hover:underline"
                    >
                      {row.internal_code}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-fg">{row.equipment_types?.name}</td>
                  <td className="px-4 py-3 text-fg">{clientName.get(row.client_id) ?? "—"}</td>
                  <td className="px-4 py-3 text-fg">{row.client_sites?.name}</td>
                  <td className="px-4 py-3">
                    <Badge variant={STATUS_VARIANT[row.status]}>{c[row.status]}</Badge>
                  </td>
                  <td className="px-4 py-3 text-fg tabular-nums">
                    {row.last_maintenance_on ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {lastPage > 1 ? (
        <nav aria-label={c.page} className="flex items-center gap-4 text-sm">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="text-link hover:underline">
              {c.previous}
            </Link>
          ) : null}
          <span className="text-fg-muted tabular-nums">
            {c.page} {page} / {lastPage}
          </span>
          {page < lastPage ? (
            <Link href={pageHref(page + 1)} className="text-link hover:underline">
              {c.next}
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
