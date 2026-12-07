// Solo en el servidor. Envío de correo (Resend o registro local) y entrega de avisos `notifications` por correo.
import type { SupabaseClient } from "@supabase/supabase-js";
import { Resend } from "resend";
import { emailEnv, siteEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  /** Por defecto RESEND_DEFAULT_FROM. */
  from?: string;
  replyTo?: string;
};

export type SendEmailResult = { ok: true; id: string } | { ok: false; error: string };

/**
 * Envía un correo. Con EMAIL_TRANSPORT=log no instancia Resend: escribe una línea JSON con destinatario y
 * asunto y devuelve `{ ok: true, id: "log" }`.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const env = emailEnv();
  if (env.EMAIL_TRANSPORT === "log") {
    console.info(JSON.stringify({ event: "email.log", to: input.to, subject: input.subject }));
    return { ok: true, id: "log" };
  }

  try {
    const resend = new Resend(env.RESEND_API_KEY);
    const { data, error } = await resend.emails.send({
      from: input.from ?? env.RESEND_DEFAULT_FROM,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
      ...(input.replyTo ? { replyTo: input.replyTo } : {}),
    });
    if (error || !data) return { ok: false, error: error?.name ?? "resend_error" };
    return { ok: true, id: data.id };
  } catch {
    return { ok: false, error: "resend_unreachable" };
  }
}

type Locale = "es" | "en";

type PendingNotification = {
  id: string;
  type: string;
  payload: unknown;
  delivery_attempts: number;
  recipient: { email: string | null; locale: string | null } | null;
  organization: {
    name: string;
    email_from_name: string | null;
    email_from_address: string | null;
    email_reply_to: string | null;
  } | null;
};

type Message = { subject: string; html: string; text: string };

const MAX_ATTEMPTS = 3;

const GENERIC: Record<string, Record<Locale, { subject: string; body: string }>> = {
  fault_report: {
    es: {
      subject: "Nuevo reporte de falla",
      body: "Un cliente reportó una falla. Ingrese para revisarla y programar la atención.",
    },
    en: {
      subject: "New fault report",
      body: "A client reported a fault. Sign in to review it and schedule the visit.",
    },
  },
  default: {
    es: { subject: "Tiene un aviso nuevo", body: "Ingrese para ver el detalle." },
    en: { subject: "You have a new alert", body: "Sign in to see the details." },
  },
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Usa subject/html/text del payload si los trae; si no, un mensaje genérico por tipo e idioma. */
function messageFor(row: PendingNotification): Message {
  const payload = (row.payload ?? {}) as Record<string, unknown>;
  if (
    typeof payload.subject === "string" &&
    typeof payload.html === "string" &&
    typeof payload.text === "string"
  ) {
    return { subject: payload.subject, html: payload.html, text: payload.text };
  }
  const locale: Locale = row.recipient?.locale === "en" ? "en" : "es";
  const copy = (GENERIC[row.type] ?? GENERIC.default)?.[locale] ?? {
    subject: "My Maintenance Intelligence",
    body: "",
  };
  const url = `${siteEnv().NEXT_PUBLIC_SITE_URL}/dashboard`;
  return {
    subject: copy.subject,
    text: `${copy.body}\n\n${url}`,
    html: `<p>${escapeHtml(copy.body)}</p><p><a href="${escapeHtml(url)}">${escapeHtml(url)}</a></p>`,
  };
}

function senderOf(org: PendingNotification["organization"]): string | undefined {
  if (!org?.email_from_address) return undefined;
  return `${org.email_from_name || org.name} <${org.email_from_address}>`;
}

/**
 * Envía los avisos por correo en `pending` o `failed` con menos de 3 intentos. Marca cada uno `sent` o
 * `failed` e incrementa `delivery_attempts`. Devuelve cuántos envió. Requiere el cliente admin.
 */
export async function deliverPendingNotifications(
  admin: SupabaseClient<Database>,
  limit = 50,
): Promise<number> {
  const { data, error } = await admin
    .from("notifications")
    .select(
      "id, type, payload, delivery_attempts, recipient:profiles!notifications_user_id_fkey(email, locale), organization:organizations(name, email_from_name, email_from_address, email_reply_to)",
    )
    .eq("channel", "email")
    .in("delivery_status", ["pending", "failed"])
    .lt("delivery_attempts", MAX_ATTEMPTS)
    .order("created_at")
    .limit(limit);
  if (error || !data) return 0;

  let sent = 0;
  for (const row of data as unknown as PendingNotification[]) {
    const to = row.recipient?.email;
    const result: SendEmailResult = to
      ? await sendEmail({
          to,
          ...messageFor(row),
          from: senderOf(row.organization),
          replyTo: row.organization?.email_reply_to ?? undefined,
        })
      : { ok: false, error: "no_recipient" };
    if (result.ok) sent += 1;
    await admin
      .from("notifications")
      .update({
        delivery_status: result.ok ? "sent" : "failed",
        delivery_attempts: row.delivery_attempts + 1,
      })
      .eq("id", row.id);
  }
  return sent;
}
