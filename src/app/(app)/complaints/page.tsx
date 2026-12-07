import Link from "next/link";
import { getLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { complaintCategoryLabel, complaintStatusLabel } from "@/lib/quality/labels";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ComplaintCategory } from "@/lib/validation/quality";

const copy = defineCopy({
  es: {
    eyebrow: "CALIDAD",
    title: "Reclamos.",
    lead: "Reclamos de los clientes con su plazo de atención. Los vencidos aparecen marcados.",
    folio: "Folio",
    client: "Cliente",
    order: "Orden",
    category: "Categoría",
    status: "Estado",
    due: "Vence",
    overdue: "Vencido",
    empty: "No hay reclamos registrados.",
    error: "No pudimos cargar los reclamos.",
    retry: "Reintentar",
  },
  en: {
    eyebrow: "QUALITY",
    title: "Complaints.",
    lead: "Client complaints with their response deadline. Overdue ones are flagged.",
    folio: "Folio",
    client: "Client",
    order: "Order",
    category: "Category",
    status: "Status",
    due: "Due",
    overdue: "Overdue",
    empty: "There are no complaints.",
    error: "We could not load the complaints.",
    retry: "Retry",
  },
});

const CLOSED = new Set(["resolved", "closed"]);

export default async function ComplaintsPage() {
  const ctx = await requireInternal("complaints.manage");
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const supabase = await createSupabaseServerClient();
  const { data: complaints, error } = await supabase
    .from("service_complaints")
    .select("id, folio, category, status, due_at, clients(trade_name), work_orders(number)")
    .eq("organization_id", ctx.org?.id ?? "")
    .order("created_at", { ascending: false })
    .limit(200);
  const dateTime = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Costa_Rica",
  });
  const now = Date.now();
  const th = "px-4 py-3 font-semibold";

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
      </section>

      {error ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-6">
          <p role="alert" className="text-sm text-destructive">
            {c.error}
          </p>
          <Link
            href="/complaints"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-link"
          >
            {c.retry}
          </Link>
        </div>
      ) : !complaints || complaints.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
          {c.empty}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-fg-muted">
              <tr>
                <th className={th}>{c.folio}</th>
                <th className={th}>{c.client}</th>
                <th className={th}>{c.order}</th>
                <th className={th}>{c.category}</th>
                <th className={th}>{c.status}</th>
                <th className={th}>{c.due}</th>
              </tr>
            </thead>
            <tbody>
              {complaints.map((complaint) => {
                const overdue = !CLOSED.has(complaint.status) && Date.parse(complaint.due_at) < now;
                return (
                  <tr key={complaint.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-medium tabular-nums">
                      <Link
                        href={`/complaints/${complaint.id}`}
                        className="text-link hover:underline"
                      >
                        {complaint.folio}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-fg">{complaint.clients?.trade_name}</td>
                    <td className="px-4 py-3 tabular-nums text-fg">
                      {complaint.work_orders?.number}
                    </td>
                    <td className="px-4 py-3 text-fg">
                      {complaintCategoryLabel[complaint.category as ComplaintCategory][locale]}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="outline">
                        {complaintStatusLabel[complaint.status][locale]}
                      </Badge>
                    </td>
                    <td
                      className={`px-4 py-3 tabular-nums ${overdue ? "text-destructive" : "text-fg"}`}
                    >
                      {dateTime.format(new Date(complaint.due_at))}
                      {overdue ? <span className="ml-2 font-semibold">{c.overdue}</span> : null}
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
