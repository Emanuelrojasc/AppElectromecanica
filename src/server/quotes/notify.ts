import { defineCopy, resolveLocale } from "@/i18n/locale";
import { deliverPendingNotifications } from "@/lib/email/send";
import { renderNotice } from "@/lib/email/templates/notice";
import { siteEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// Módulo de servidor sin "use server": sus funciones no se exponen como acciones.

const noticeCopy = defineCopy({
  es: {
    title: (number: string) => `Tiene una cotización nueva por aprobar: ${number}.`,
    body: "Revise el detalle y apruébela o recházela en el portal.",
    cta: "Revisar cotización",
  },
  en: {
    title: (number: string) => `You have a new quote to approve: ${number}.`,
    body: "Review the details and approve or reject it in the portal.",
    cta: "Review quote",
  },
});

/**
 * Avisos quote_pending (correo e in_app) para los usuarios del cliente de la cotización que tienen quotes.approve.
 * Se llama solo después de verificar quotes.send y de enviar la cotización con la sesión del usuario.
 */
export async function notifyQuotePending(quoteId: string): Promise<number> {
  const admin = createSupabaseAdminClient();
  const { data: quote } = await admin
    .from("quotes")
    .select("id, number, organization_id, client_id")
    .eq("id", quoteId)
    .maybeSingle();
  if (!quote) return 0;

  const { data: grants } = await admin
    .from("role_permissions")
    .select("role_id")
    .eq("organization_id", quote.organization_id)
    .eq("permission_code", "quotes.approve")
    .eq("is_active", true);
  const roleIds = (grants ?? []).map((row) => row.role_id);
  if (roleIds.length === 0) return 0;
  const { data: holders } = await admin
    .from("user_roles")
    .select("user_id")
    .eq("organization_id", quote.organization_id)
    .in("role_id", roleIds)
    .eq("is_active", true);
  const holderIds = [...new Set((holders ?? []).map((row) => row.user_id))];
  if (holderIds.length === 0) return 0;
  const { data: profiles } = await admin
    .from("profiles")
    .select("id, locale")
    .eq("user_type", "client")
    .eq("client_id", quote.client_id)
    .in("id", holderIds);
  if (!profiles || profiles.length === 0) return 0;

  const site = siteEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const ctaUrl = `${site}/portal/quotes/${quote.id}`;
  const { data: organization } = await admin
    .from("organizations")
    .select("name")
    .eq("id", quote.organization_id)
    .maybeSingle();
  const organizationName = organization?.name ?? "";
  const rows = [];
  for (const profile of profiles) {
    const n = noticeCopy[resolveLocale(profile.locale)];
    const payload = await renderNotice({
      title: n.title(quote.number),
      body: n.body,
      ctaLabel: n.cta,
      ctaUrl,
      organizationName,
    });
    const base = {
      organization_id: quote.organization_id,
      user_id: profile.id,
      type: "quote_pending",
      reference_table: "quotes",
      reference_id: quote.id,
    };
    rows.push({ ...base, channel: "email", payload });
    rows.push({
      ...base,
      channel: "in_app",
      payload: { quote_id: quote.id, number: quote.number },
    });
  }
  await admin.from("notifications").insert(rows);
  await deliverPendingNotifications(admin);
  return profiles.length;
}
