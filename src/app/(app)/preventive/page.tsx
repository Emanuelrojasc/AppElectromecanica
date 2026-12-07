import { revalidatePath } from "next/cache";
import Link from "next/link";
import { getLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { dismissSuggestion } from "@/server/preventive/actions";

const copy = defineCopy({
  es: {
    eyebrow: "PREVENTIVOS",
    title: "Mantenimientos por vencer.",
    lead: "Equipos que pronto necesitan un preventivo. Cree la orden o descarte la sugerencia.",
    equipment: "Equipo",
    client: "Cliente",
    site: "Sede",
    dueOn: "Vence",
    source: "Origen",
    actions: "Acciones",
    sources: { cron: "Calculado", client_request: "Solicitado por el cliente" },
    createOrder: "Crear orden",
    dismiss: "Descartar",
    empty: "No hay mantenimientos preventivos por vencer.",
    error: "No pudimos cargar las sugerencias.",
    retry: "Reintentar",
  },
  en: {
    eyebrow: "PREVENTIVE",
    title: "Maintenance coming due.",
    lead: "Equipment that needs preventive maintenance soon. Create the order or dismiss the suggestion.",
    equipment: "Equipment",
    client: "Client",
    site: "Site",
    dueOn: "Due",
    source: "Source",
    actions: "Actions",
    sources: { cron: "Calculated", client_request: "Requested by the client" },
    createOrder: "Create order",
    dismiss: "Dismiss",
    empty: "There is no preventive maintenance coming due.",
    error: "We could not load the suggestions.",
    retry: "Retry",
  },
});

async function dismissAction(formData: FormData) {
  "use server";
  await dismissSuggestion({ id: String(formData.get("id") ?? "") });
  revalidatePath("/preventive");
}

export default async function PreventivePage() {
  const ctx = await requireInternal("orders.create");
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];

  const supabase = await createSupabaseServerClient();
  const { data: rows, error } = await supabase
    .from("preventive_suggestions")
    .select(
      "id, due_on, source, equipment_id, equipment(internal_code, client_sites(name, clients(trade_name)))",
    )
    .eq("organization_id", ctx.org?.id ?? "")
    .eq("status", "open")
    .eq("is_active", true)
    .order("due_on")
    .limit(200);

  const dateFormat = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
      </section>

      {error ? (
        <div className="flex flex-wrap items-center gap-4 rounded-lg border border-border bg-surface p-6">
          <p className="text-sm text-destructive">{c.error}</p>
          <Link href="/preventive" className={buttonVariants({ variant: "outline" })}>
            {c.retry}
          </Link>
        </div>
      ) : (rows ?? []).length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
          {c.empty}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-fg-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">{c.equipment}</th>
                <th className="px-4 py-3 font-semibold">{c.client}</th>
                <th className="px-4 py-3 font-semibold">{c.site}</th>
                <th className="px-4 py-3 font-semibold">{c.dueOn}</th>
                <th className="px-4 py-3 font-semibold">{c.source}</th>
                <th className="px-4 py-3 font-semibold">{c.actions}</th>
              </tr>
            </thead>
            <tbody>
              {(rows ?? []).map((row) => (
                <tr key={row.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium">
                    <Link
                      href={`/equipment/${row.equipment_id}`}
                      className="text-link hover:underline"
                    >
                      {row.equipment?.internal_code}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-fg">
                    {row.equipment?.client_sites?.clients?.trade_name}
                  </td>
                  <td className="px-4 py-3 text-fg">{row.equipment?.client_sites?.name}</td>
                  <td className="px-4 py-3 tabular-nums text-fg">
                    {dateFormat.format(new Date(`${row.due_on}T00:00:00Z`))}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant="outline">
                      {c.sources[row.source as keyof typeof c.sources] ?? row.source}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/orders/new?equipment=${row.equipment_id}`}
                        className={buttonVariants({
                          className: "h-11 bg-cta px-4 text-cta-foreground hover:bg-cta/90",
                        })}
                      >
                        {c.createOrder}
                      </Link>
                      <form action={dismissAction}>
                        <input type="hidden" name="id" value={row.id} />
                        <Button type="submit" variant="outline" className="h-11 px-4">
                          {c.dismiss}
                        </Button>
                      </form>
                    </div>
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
