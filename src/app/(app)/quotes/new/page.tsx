import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { AuthorizationForm } from "@/components/quotes/authorization-form";
import { QuoteForm, type QuoteFormOrder } from "@/components/quotes/quote-form";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { crNowLocal } from "@/lib/quotes/labels";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { crToday } from "@/lib/validation/equipment";
import { addDays } from "@/lib/validation/quotes";
import { authorizeWork, createQuote } from "@/server/quotes/actions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const copy = defineCopy({
  es: {
    back: "Volver a cotizaciones",
    eyebrow: "COMERCIAL",
    title: "Nueva cotización.",
    lead: "Complete los datos generales. Los ítems se agregan en el siguiente paso.",
    orderLead:
      "La orden espera la aprobación del cliente: cotice el trabajo o registre su autorización directa.",
  },
  en: {
    back: "Back to quotes",
    eyebrow: "COMMERCIAL",
    title: "New quote.",
    lead: "Fill in the general details. Items are added in the next step.",
    orderLead:
      "The order is awaiting client approval: quote the work or record a direct authorization.",
  },
});

export default async function NewQuotePage({ searchParams }: PageProps<"/quotes/new">) {
  const ctx = await requireInternal("quotes.create");
  const c = copy[resolveLocale(await getLocale())];
  const query = await searchParams;
  const orderId = typeof query.order === "string" ? query.order : undefined;
  if (orderId && !UUID.test(orderId)) notFound();

  const supabase = await createSupabaseServerClient();
  const orgId = ctx.org?.id ?? "";
  let order: (QuoteFormOrder & { status: string }) | null = null;
  if (orderId) {
    const { data } = await supabase
      .from("work_orders")
      .select("id, number, status, client_id")
      .eq("id", orderId)
      .eq("organization_id", orgId)
      .maybeSingle();
    if (!data) notFound();
    const { data: client } = await supabase
      .from("clients")
      .select("trade_name")
      .eq("id", data.client_id)
      .maybeSingle();
    order = {
      id: data.id,
      number: data.number,
      status: data.status,
      clientId: data.client_id,
      clientName: client?.trade_name ?? "",
    };
  }
  const { data: clients } = order
    ? { data: [] }
    : await supabase
        .from("clients")
        .select("id, trade_name")
        .eq("organization_id", orgId)
        .eq("is_active", true)
        .order("trade_name");
  const canAuthorize = order?.status === "awaiting_approval" && ctx.can("corrective.create");

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <section className="flex flex-col gap-3">
        <Link href="/quotes" className="text-sm text-link hover:underline">
          {c.back}
        </Link>
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{canAuthorize ? c.orderLead : c.lead}</p>
      </section>
      <QuoteForm
        clients={(clients ?? []).map((client) => ({ id: client.id, name: client.trade_name }))}
        order={order}
        defaultValidUntil={addDays(crToday(), 15)}
        createQuote={createQuote}
      />
      {order && canAuthorize ? (
        <AuthorizationForm
          orderId={order.id}
          defaultAuthorizedAt={crNowLocal()}
          authorizeWork={authorizeWork}
        />
      ) : null}
    </div>
  );
}
