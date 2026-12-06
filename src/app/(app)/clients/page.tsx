import Link from "next/link";
import { getLocale } from "next-intl/server";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PAGE_SIZE = 25;

const copy = defineCopy({
  es: {
    eyebrow: "CLIENTES",
    title: "Clientes.",
    lead: "Busque por nombre o identificación.",
    search: "Buscar cliente",
    searchButton: "Buscar",
    newClient: "Nuevo cliente",
    name: "Nombre comercial",
    id: "Identificación",
    phone: "Teléfono",
    email: "Correo de facturación",
    empty: "No hay clientes que coincidan.",
    emptyAll: "Todavía no hay clientes.",
    previous: "Anterior",
    next: "Siguiente",
    page: "Página",
  },
  en: {
    eyebrow: "CLIENTS",
    title: "Clients.",
    lead: "Search by name or identification.",
    search: "Search client",
    searchButton: "Search",
    newClient: "New client",
    name: "Trade name",
    id: "Identification",
    phone: "Phone",
    email: "Billing email",
    empty: "No clients match.",
    emptyAll: "There are no clients yet.",
    previous: "Previous",
    next: "Next",
    page: "Page",
  },
});

/** Quita los caracteres que tienen significado en los filtros de PostgREST. */
function sanitizeSearch(value: string): string {
  return value
    .replace(/[%,()*\\]/g, " ")
    .trim()
    .slice(0, 80);
}

function pageHref(page: number, q: string): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/clients?${query}` : "/clients";
}

export default async function ClientsPage({ searchParams }: PageProps<"/clients">) {
  const ctx = await requireInternal("clients.view");
  const c = copy[resolveLocale(await getLocale())];
  const params = await searchParams;
  const q = typeof params.q === "string" ? sanitizeSearch(params.q) : "";
  const page = Math.max(1, Number.parseInt(String(params.page ?? "1"), 10) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("clients")
    .select("id, trade_name, id_type, id_number, phone, billing_email", { count: "exact" })
    .eq("organization_id", ctx.org?.id ?? "")
    .eq("is_active", true)
    .order("trade_name")
    .range(from, from + PAGE_SIZE - 1);
  if (q) query = query.or(`trade_name.ilike.%${q}%,id_number.ilike.%${q}%`);
  const { data: clients, count } = await query;

  const total = count ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
      </section>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <form action="/clients" method="get" className="flex items-end gap-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="q">{c.search}</Label>
            <Input id="q" name="q" type="search" defaultValue={q} className="h-11 w-64" />
          </div>
          <Button type="submit" variant="outline" className="h-11">
            {c.searchButton}
          </Button>
        </form>
        {ctx.can("clients.edit") ? (
          <Link
            href="/clients/new"
            className={buttonVariants({
              className: "h-11 bg-cta px-6 text-cta-foreground hover:bg-cta/90",
            })}
          >
            {c.newClient}
          </Link>
        ) : null}
      </div>

      {!clients || clients.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
          {q ? c.empty : c.emptyAll}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-fg-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">{c.name}</th>
                <th className="px-4 py-3 font-semibold">{c.id}</th>
                <th className="px-4 py-3 font-semibold">{c.phone}</th>
                <th className="px-4 py-3 font-semibold">{c.email}</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((client) => (
                <tr key={client.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <Link
                      href={`/clients/${client.id}`}
                      className="font-medium text-link hover:underline"
                    >
                      {client.trade_name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-fg tabular-nums">{client.id_number}</td>
                  <td className="px-4 py-3 text-fg tabular-nums">{client.phone ?? "—"}</td>
                  <td className="px-4 py-3 text-fg">{client.billing_email ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {lastPage > 1 ? (
        <nav aria-label={c.page} className="flex items-center gap-4 text-sm">
          {page > 1 ? (
            <Link href={pageHref(page - 1, q)} className="text-link hover:underline">
              {c.previous}
            </Link>
          ) : null}
          <span className="text-fg-muted tabular-nums">
            {c.page} {page} / {lastPage}
          </span>
          {page < lastPage ? (
            <Link href={pageHref(page + 1, q)} className="text-link hover:underline">
              {c.next}
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
