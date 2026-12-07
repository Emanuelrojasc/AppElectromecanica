import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { ReceptionForm } from "@/components/receptions/reception-form";
import { type ReceptionInfo, ReceptionSummary } from "@/components/receptions/reception-summary";
import { Badge } from "@/components/ui/badge";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireClient } from "@/lib/auth/guards";
import { type OrderStatus, statusLabel } from "@/lib/orders/state-machine";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { submitRemoteReception } from "@/server/receptions/actions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const copy = defineCopy({
  es: {
    eyebrow: "Recepción del trabajo",
    lead: "Revise el informe y registre su decisión con su firma.",
    draft: "Ver informe (borrador)",
    closed: "Esta orden no está pendiente de recepción.",
  },
  en: {
    eyebrow: "Work acceptance",
    lead: "Review the report and record your decision with your signature.",
    draft: "View report (draft)",
    closed: "This order is not pending acceptance.",
  },
});

// Recepción remota: usuario del cliente con work.accept (si no, 404) y orden de su cliente (RLS; si no, 404).
export default async function PortalReceptionPage({
  params,
}: PageProps<"/portal/receptions/[id]">) {
  await requireClient("work.accept");
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createSupabaseServerClient();
  const [{ data: order }, { data: reception }] = await Promise.all([
    supabase
      .from("work_orders")
      .select("id, number, status, client_sites(name)")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("work_receptions")
      .select(
        "decision, signer_name, comment, signed_at, profiles!work_receptions_client_user_id_fkey(full_name)",
      )
      .eq("work_order_id", id)
      .order("signed_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (!order) notFound();
  const status = order.status as OrderStatus;
  const info: ReceptionInfo | null = reception
    ? {
        decision: reception.decision,
        signer: reception.signer_name ?? reception.profiles?.full_name ?? null,
        comment: reception.comment,
        signedAt: reception.signed_at,
      }
    : null;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted uppercase">
          {c.eyebrow}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tabular-nums tracking-[-0.025em] text-fg">
            {order.number}
          </h1>
          <Badge variant="outline">{statusLabel[status][locale]}</Badge>
        </div>
        {order.client_sites?.name ? (
          <p className="text-sm text-fg-muted">{order.client_sites.name}</p>
        ) : null}
      </header>

      <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-6">
        {status === "pending_acceptance" ? (
          <>
            <p className="text-base text-fg-muted">{c.lead}</p>
            <a
              href={`/api/v1/orders/${order.id}/report`}
              className="inline-flex h-11 w-fit items-center rounded-lg border border-border px-4 text-sm font-semibold text-link"
            >
              {c.draft}
            </a>
            <ReceptionForm orderId={order.id} mode="remote" submit={submitRemoteReception} />
          </>
        ) : info ? (
          <ReceptionSummary orderId={order.id} reception={info} locale={locale} />
        ) : (
          <p className="text-sm text-fg-muted">{c.closed}</p>
        )}
      </section>
    </div>
  );
}
