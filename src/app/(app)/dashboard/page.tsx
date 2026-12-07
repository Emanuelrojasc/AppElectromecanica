import Link from "next/link";
import { getLocale } from "next-intl/server";
import { OrdersByStatus } from "@/components/charts/orders-by-status";
import { buttonVariants } from "@/components/ui/button";
import { resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { statusLabel } from "@/lib/orders/state-machine";
import {
  averageRating,
  myPendingOrders,
  openFaultReports,
  ordersByStatus,
  outOfRangeLast30Days,
  overduePreventives,
  pendingQuotes,
} from "@/server/analytics/queries";
import { copy } from "./copy";

const CLOSED = new Set(["accepted", "cancelled"]);
const eyebrow = "text-xs font-semibold tracking-[0.24em] text-fg-muted";
const h2 = "text-xl font-bold text-fg";
const panel = "flex flex-col gap-4 rounded-lg border border-border bg-surface p-6";
const retry = buttonVariants({ variant: "outline", className: "h-11 self-start" });

export default async function DashboardPage() {
  const ctx = await requireInternal();
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const canAnalytics = ctx.can("analytics.export");
  const canFaults = ctx.can("fault_reports.manage");

  const [byStatus, overdue, outOfRange, rating, quotes, faults, mine] = await Promise.all([
    canAnalytics ? ordersByStatus() : null,
    canAnalytics ? overduePreventives() : null,
    canAnalytics ? outOfRangeLast30Days() : null,
    canAnalytics ? averageRating() : null,
    canAnalytics ? pendingQuotes() : null,
    canFaults ? openFaultReports() : null,
    !canAnalytics && !canFaults ? myPendingOrders() : null,
  ]);
  const number = new Intl.NumberFormat(locale === "en" ? "en-US" : "es-CR");
  const date = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    dateStyle: "medium",
    timeZone: "America/Costa_Rica",
  });
  const openCount = byStatus?.ok
    ? byStatus.data.filter((row) => !CLOSED.has(row.status)).reduce((s, r) => s + r.count, 0)
    : null;
  const tiles = canAnalytics
    ? [
        { label: c.openOrders, href: "/orders", value: openCount, hint: null },
        {
          label: c.overdue,
          href: "/preventive",
          value: overdue?.ok ? overdue.data : null,
          hint: null,
        },
        {
          label: c.outOfRange,
          href: "/orders?kind=preventive&status=accepted",
          value: outOfRange?.ok ? outOfRange.data : null,
          hint: null,
        },
        {
          label: c.rating,
          href: "/orders?status=accepted",
          value: rating?.ok ? rating.data.average : null,
          hint: rating?.ok ? c.ratingCount(rating.data.count) : null,
        },
        { label: c.quotes, href: "/quotes", value: quotes?.ok ? quotes.data : null, hint: null },
      ]
    : [];
  const loadFailed = [byStatus, overdue, outOfRange, rating, quotes].some((r) => r && !r.ok);

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className={eyebrow}>{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
      </section>

      {canAnalytics && (
        <>
          {loadFailed && (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4"
            >
              <p className="text-destructive">{c.error}</p>
              <Link href="/dashboard" className={retry}>
                {c.retry}
              </Link>
            </div>
          )}
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {tiles.map((tile) => (
              <li key={tile.label}>
                <Link
                  href={tile.href}
                  className="flex h-full min-h-24 flex-col gap-2 rounded-lg border border-border bg-surface p-4 transition-colors duration-150 hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <span className="text-sm text-fg-muted">{tile.label}</span>
                  <span className="text-2xl font-extrabold text-fg tabular-nums">
                    {tile.value === null ? c.noData : number.format(tile.value)}
                  </span>
                  {tile.hint && <span className="text-xs text-fg-muted">{tile.hint}</span>}
                </Link>
              </li>
            ))}
          </ul>
          {byStatus?.ok && (
            <section className={panel}>
              <p className={eyebrow}>{c.chartEyebrow}</p>
              <h2 className={h2}>{c.chartTitle}</h2>
              <OrdersByStatus
                data={byStatus.data}
                locale={locale}
                ariaLabel={c.chartAria}
                labels={{ status: c.status, count: c.count }}
              />
            </section>
          )}
        </>
      )}

      {faults && (
        <section className={panel}>
          <p className={eyebrow}>{c.faultsEyebrow}</p>
          <h2 className={h2}>{c.faultsTitle}</h2>
          {!faults.ok ? (
            <div role="alert" className="flex flex-col gap-3">
              <p className="text-destructive">{c.error}</p>
              <Link href="/dashboard" className={retry}>
                {c.retry}
              </Link>
            </div>
          ) : faults.data.length === 0 ? (
            <p className="text-fg-muted">{c.faultsEmpty}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {faults.data.map((report) => {
                const query = new URLSearchParams({ kind: "corrective", fault: report.id });
                if (report.equipmentId) query.set("equipment", report.equipmentId);
                return (
                  <li
                    key={report.id}
                    className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex flex-col gap-1">
                      <p className="font-semibold text-fg">
                        {[report.clientName, report.siteName, report.equipmentCode]
                          .filter(Boolean)
                          .join(" · ") || c.none}
                      </p>
                      <p className="line-clamp-2 text-sm text-fg-muted">{report.description}</p>
                      <p className="text-xs text-fg-muted">
                        {c.urgency[report.urgency] ?? report.urgency} ·{" "}
                        {date.format(new Date(report.createdAt))}
                      </p>
                    </div>
                    <Link
                      href={`/orders/new?${query.toString()}`}
                      className={buttonVariants({ className: "h-11 shrink-0" })}
                    >
                      {c.createCorrective}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {mine && (
        <section className={panel}>
          <p className={eyebrow}>{c.mineEyebrow}</p>
          <h2 className={h2}>{c.mineTitle}</h2>
          {!mine.ok ? (
            <div role="alert" className="flex flex-col gap-3">
              <p className="text-destructive">{c.error}</p>
              <Link href="/dashboard" className={retry}>
                {c.retry}
              </Link>
            </div>
          ) : mine.data.length === 0 ? (
            <p className="text-fg-muted">{c.mineEmpty}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {mine.data.map((order) => (
                <li key={order.id}>
                  <Link
                    href={
                      ctx.can("orders.execute") ? `/tech/orders/${order.id}` : `/orders/${order.id}`
                    }
                    className="flex min-h-11 flex-col gap-1 py-3 hover:text-link"
                  >
                    <span className="font-semibold text-fg tabular-nums">
                      {order.number} · {statusLabel[order.status][locale]}
                    </span>
                    <span className="text-sm text-fg-muted">
                      {[
                        order.clientName,
                        order.siteName,
                        order.scheduledAt && date.format(new Date(order.scheduledAt)),
                      ]
                        .filter(Boolean)
                        .join(" · ") || c.none}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
