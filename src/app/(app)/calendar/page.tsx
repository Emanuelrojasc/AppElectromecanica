import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, startOfWeek } from "date-fns";
import Link from "next/link";
import { getLocale } from "next-intl/server";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { statusLabel } from "@/lib/orders/state-machine";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const copy = defineCopy({
  es: {
    eyebrow: "OPERACIÓN",
    title: "Calendario de órdenes.",
    lead: "Órdenes por fecha programada, en hora de Costa Rica.",
    previous: "Mes anterior",
    next: "Mes siguiente",
    weekdays: ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"],
    empty: "No hay órdenes programadas este mes.",
  },
  en: {
    eyebrow: "OPERATIONS",
    title: "Order calendar.",
    lead: "Orders by scheduled date, in Costa Rica time.",
    previous: "Previous month",
    next: "Next month",
    weekdays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    empty: "There are no orders scheduled this month.",
  },
});

const TZ = "America/Costa_Rica";
/** Fecha AAAA-MM-DD de un instante en Costa Rica. */
const crDay = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(date);

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const ctx = await requireInternal("orders.view_all");
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const query = await searchParams;

  // ?month=AAAA-MM; por defecto el mes actual en Costa Rica. Las fechas del calendario son días "de
  // calendario" (medianoche local del servidor), solo se usan para armar la cuadrícula y sus claves.
  const param = typeof query.month === "string" ? query.month : "";
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(param) ? param : crDay(new Date()).slice(0, 7);
  const [year, monthIndex] = month.split("-").map(Number) as [number, number];
  const first = new Date(year, monthIndex - 1, 1);
  const nextFirst = addMonths(first, 1);
  const nextMonth = format(nextFirst, "yyyy-MM");

  const supabase = await createSupabaseServerClient();
  const { data: orders } = await supabase
    .from("work_orders")
    .select("id, number, status, scheduled_at")
    .eq("organization_id", ctx.org?.id ?? "")
    .eq("is_active", true)
    .gte("scheduled_at", `${month}-01T00:00:00-06:00`)
    .lt("scheduled_at", `${nextMonth}-01T00:00:00-06:00`)
    .order("scheduled_at");

  const byDay = new Map<string, NonNullable<typeof orders>>();
  for (const order of orders ?? []) {
    if (!order.scheduled_at) continue;
    const key = crDay(new Date(order.scheduled_at));
    byDay.set(key, [...(byDay.get(key) ?? []), order]);
  }
  const days = eachDayOfInterval({
    start: startOfWeek(first, { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(first), { weekStartsOn: 1 }),
  });
  const monthTitle = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, monthIndex - 1, 15)));
  const dayTitle = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  const time = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    timeStyle: "short",
    timeZone: TZ,
  });
  const orderLink = (order: NonNullable<typeof orders>[number]) => (
    <Link
      href={`/orders/${order.id}`}
      className="block rounded-lg border border-border bg-surface px-2 py-1 text-xs text-link hover:underline"
    >
      <span className="font-semibold tabular-nums">{order.number}</span>
      <span className="block text-fg-muted">
        {order.scheduled_at ? time.format(new Date(order.scheduled_at)) : ""} ·{" "}
        {statusLabel[order.status][locale]}
      </span>
    </Link>
  );
  const daysWithOrders = days.filter((day) => byDay.has(format(day, "yyyy-MM-dd")));

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
        <nav className="flex flex-wrap items-center gap-4">
          <Link
            href={`/calendar?month=${format(addMonths(first, -1), "yyyy-MM")}`}
            className="text-sm text-link hover:underline"
          >
            {c.previous}
          </Link>
          <h2 className="text-lg font-bold text-fg first-letter:uppercase">{monthTitle}</h2>
          <Link href={`/calendar?month=${nextMonth}`} className="text-sm text-link hover:underline">
            {c.next}
          </Link>
        </nav>
      </section>

      {/* Escritorio: cuadrícula mensual */}
      <section className="hidden lg:grid lg:grid-cols-7 lg:gap-2" aria-label={monthTitle}>
        {c.weekdays.map((weekday) => (
          <p key={weekday} className="text-xs font-semibold tracking-[0.24em] text-fg-muted">
            {weekday.toUpperCase()}
          </p>
        ))}
        {days.map((day) => {
          const key = format(day, "yyyy-MM-dd");
          const inMonth = key.startsWith(month);
          return (
            <div
              key={key}
              className={`flex min-h-24 flex-col gap-1 rounded-lg border border-border p-2 ${inMonth ? "bg-surface" : "bg-background opacity-60"}`}
            >
              <span className="text-xs text-fg-muted tabular-nums">{day.getDate()}</span>
              {(byDay.get(key) ?? []).map((order) => (
                <div key={order.id}>{orderLink(order)}</div>
              ))}
            </div>
          );
        })}
      </section>

      {/* Móvil: lista por día */}
      <div className="flex flex-col gap-4 lg:hidden">
        {daysWithOrders.length === 0 ? (
          <p className="rounded-lg border border-border bg-surface p-6 text-sm text-fg-muted">
            {c.empty}
          </p>
        ) : (
          daysWithOrders.map((day) => {
            const key = format(day, "yyyy-MM-dd");
            return (
              <section key={key} className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold text-fg first-letter:uppercase">
                  {dayTitle.format(new Date(`${key}T12:00:00Z`))}
                </h3>
                {(byDay.get(key) ?? []).map((order) => (
                  <div key={order.id}>{orderLink(order)}</div>
                ))}
              </section>
            );
          })
        )}
      </div>
    </div>
  );
}
