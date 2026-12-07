import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { ReceptionForm } from "@/components/receptions/reception-form";
import { type ReceptionInfo, ReceptionSummary } from "@/components/receptions/reception-summary";
import { RequestReceptionButton } from "@/components/receptions/request-reception-button";
import { Badge } from "@/components/ui/badge";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { type OrderStatus, statusLabel } from "@/lib/orders/state-machine";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requestReception, submitOnsiteReception } from "@/server/receptions/actions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const copy = defineCopy({
  es: {
    eyebrow: "Recepción del trabajo",
    requestLead: "El trabajo está finalizado. Solicite la recepción del cliente.",
    draft: "Ver informe (borrador)",
    onsiteTitle: "Firma en sitio.",
    remoteHint: "También puede esperar la recepción remota del cliente.",
    leadOnly: "El técnico líder puede registrar la firma en sitio.",
    notReady: "Finalice el trabajo antes de solicitar la recepción.",
    back: "Volver a la orden",
  },
  en: {
    eyebrow: "Work acceptance",
    requestLead: "The work is finished. Request the client's acceptance.",
    draft: "View report (draft)",
    onsiteTitle: "On-site signature.",
    remoteHint: "You can also wait for the client's remote acceptance.",
    leadOnly: "The lead technician can record the on-site signature.",
    notReady: "Finish the work before requesting acceptance.",
    back: "Back to the order",
  },
});

const linkClass =
  "inline-flex h-11 w-fit items-center rounded-lg border border-border px-4 text-sm font-semibold text-link";

// Recepción desde el teléfono del técnico: solo órdenes asignadas al usuario (otra → 404).
export default async function TechSignPage({ params }: PageProps<"/tech/orders/[id]/sign">) {
  const ctx = await requireInternal("orders.execute");
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createSupabaseServerClient();
  const { data: assignment } = await supabase
    .from("work_order_assignments")
    .select("is_lead")
    .eq("work_order_id", id)
    .eq("user_id", ctx.profile.id)
    .eq("is_active", true)
    .maybeSingle();
  if (!assignment) notFound();
  const [{ data: order }, { data: reception }] = await Promise.all([
    supabase.from("work_orders").select("id, number, status").eq("id", id).maybeSingle(),
    supabase
      .from("work_receptions")
      .select("decision, signer_name, comment, signed_at")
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
        signer: reception.signer_name,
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
      </header>

      <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-6">
        {status === "completed" ? (
          <>
            <p className="text-base text-fg-muted">{c.requestLead}</p>
            <RequestReceptionButton orderId={order.id} requestReception={requestReception} />
          </>
        ) : status === "pending_acceptance" ? (
          <>
            <a href={`/api/v1/orders/${order.id}/report`} className={linkClass}>
              {c.draft}
            </a>
            <h2 className="text-lg font-bold text-fg">{c.onsiteTitle}</h2>
            <p className="text-sm text-fg-muted">{c.remoteHint}</p>
            {assignment.is_lead ? (
              <ReceptionForm orderId={order.id} mode="onsite" submit={submitOnsiteReception} />
            ) : (
              <p className="text-sm text-warning-fg">{c.leadOnly}</p>
            )}
          </>
        ) : info && (status === "accepted" || status === "rejected") ? (
          <ReceptionSummary orderId={order.id} reception={info} locale={locale} />
        ) : (
          <>
            <p className="text-sm text-warning-fg">{c.notReady}</p>
            <Link href={`/tech/orders/${order.id}`} className={linkClass}>
              {c.back}
            </Link>
          </>
        )}
      </section>
    </div>
  );
}
