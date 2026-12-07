import { revalidatePath } from "next/cache";
import Link from "next/link";
import { getLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { type OrderStatus, statusLabel } from "@/lib/orders/state-machine";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const copy = defineCopy({
  es: {
    privacyEyebrow: "PRIVACIDAD",
    privacyTitle: "Uso de su ubicación.",
    privacyWhat:
      "Al tomar cada foto de evidencia guardamos la ubicación del teléfono y la hora en que se tomó.",
    privacyWhy:
      "Sirve para demostrar al cliente que el trabajo se hizo en su sede y en la fecha indicada.",
    privacyWho:
      "Solo la ven la jefatura y el personal de su empresa con permiso, y el cliente de esa orden. No se comparte con terceros (Ley 8968).",
    accept: "Acepto",
    notNow: "Ahora no",
    eyebrow: "CAMPO",
    title: "Mis órdenes.",
    lead: "Órdenes asignadas a usted. Las de hoy aparecen primero.",
    today: "Hoy",
    equipmentCount: "{count} equipos",
    noDate: "Sin fecha",
    empty: "No tiene órdenes asignadas por ahora.",
    error: "No pudimos cargar sus órdenes.",
    retry: "Reintentar",
  },
  en: {
    privacyEyebrow: "PRIVACY",
    privacyTitle: "Use of your location.",
    privacyWhat:
      "When you take each evidence photo we store the phone's location and the time it was taken.",
    privacyWhy: "It shows the client that the work was done at their site and on the stated date.",
    privacyWho:
      "Only management and authorized staff of your company, and the client of that order, can see it. It is not shared with third parties (Law 8968).",
    accept: "I accept",
    notNow: "Not now",
    eyebrow: "FIELD",
    title: "My orders.",
    lead: "Orders assigned to you. Today's orders come first.",
    today: "Today",
    equipmentCount: "{count} pieces of equipment",
    noDate: "No date",
    empty: "You have no assigned orders right now.",
    error: "We could not load your orders.",
    retry: "Retry",
  },
});

const OPEN_STATUSES = ["scheduled", "in_progress", "stopped", "rejected"] as const;

async function acceptGpsConsent() {
  "use server";
  const ctx = await requireInternal("orders.execute");
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("profiles")
    .update({ gps_consent_at: new Date().toISOString() })
    .eq("id", ctx.profile.id);
  revalidatePath("/tech");
}

export default async function TechPage({ searchParams }: PageProps<"/tech">) {
  const ctx = await requireInternal("orders.execute");
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const query = await searchParams;
  const supabase = await createSupabaseServerClient();

  const [{ data: profile }, { data: assignments, error }] = await Promise.all([
    supabase.from("profiles").select("gps_consent_at").eq("id", ctx.profile.id).maybeSingle(),
    supabase
      .from("work_order_assignments")
      .select(
        "work_orders!inner(id, number, status, scheduled_at, client_sites(name, clients(trade_name)), work_order_equipment(id))",
      )
      .eq("user_id", ctx.profile.id)
      .eq("is_active", true)
      .in("work_orders.status", [...OPEN_STATUSES]),
  ]);

  if (!profile?.gps_consent_at && query.consent !== "later") {
    return (
      <section className="flex max-w-prose flex-col gap-4 rounded-lg border border-border bg-surface p-6">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.privacyEyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg">{c.privacyTitle}</h1>
        <p className="text-base text-fg">{c.privacyWhat}</p>
        <p className="text-base text-fg">{c.privacyWhy}</p>
        <p className="text-base text-fg-muted">{c.privacyWho}</p>
        <div className="flex flex-wrap gap-3">
          <form action={acceptGpsConsent}>
            <Button type="submit" className="h-11 bg-cta px-6 text-cta-foreground hover:bg-cta/90">
              {c.accept}
            </Button>
          </form>
          <Link
            href="/tech?consent=later"
            className={buttonVariants({ variant: "outline", className: "h-11 px-6" })}
          >
            {c.notNow}
          </Link>
        </div>
      </section>
    );
  }

  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(
    new Date(),
  );
  const dayOf = (iso: string | null) =>
    iso
      ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(new Date(iso))
      : null;
  const orders = (assignments ?? [])
    .map((row) => row.work_orders)
    .filter((order): order is NonNullable<typeof order> => Boolean(order))
    .sort((a, b) => {
      const aToday = dayOf(a.scheduled_at) === todayKey ? 0 : 1;
      const bToday = dayOf(b.scheduled_at) === todayKey ? 0 : 1;
      if (aToday !== bToday) return aToday - bToday;
      return (a.scheduled_at ?? "9999").localeCompare(b.scheduled_at ?? "9999");
    });
  const timeFormat = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Costa_Rica",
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
          <Link href="/tech" className={buttonVariants({ variant: "outline", className: "h-11" })}>
            {c.retry}
          </Link>
        </div>
      ) : orders.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
          {c.empty}
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {orders.map((order) => (
            <li key={order.id}>
              <Link
                href={`/tech/orders/${order.id}`}
                className="flex min-h-11 flex-col gap-2 rounded-lg border border-border bg-surface p-4 transition-colors duration-150 hover:border-accent"
              >
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-lg font-bold tabular-nums text-fg">{order.number}</span>
                  <Badge variant="outline">
                    {statusLabel[order.status as OrderStatus][locale]}
                  </Badge>
                  {dayOf(order.scheduled_at) === todayKey ? <Badge>{c.today}</Badge> : null}
                </span>
                {order.client_sites ? (
                  <span className="text-sm text-fg">
                    {[order.client_sites.clients?.trade_name, order.client_sites.name]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                ) : null}
                <span className="text-sm tabular-nums text-fg-muted">
                  {order.scheduled_at ? timeFormat.format(new Date(order.scheduled_at)) : c.noDate}{" "}
                  · {c.equipmentCount.replace("{count}", String(order.work_order_equipment.length))}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
