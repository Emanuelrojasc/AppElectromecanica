"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireClient, requireInternal } from "@/lib/auth/guards";
import { deliverPendingNotifications } from "@/lib/email/send";
import { renderNotice } from "@/lib/email/templates/notice";
import { siteEnv } from "@/lib/env";
import type { OrderStatus } from "@/lib/orders/state-machine";
import { generateAndStoreReport } from "@/lib/pdf/report-data";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { signaturePath } from "@/lib/storage/paths";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  type OnsiteReceptionInput,
  onsiteReceptionSchema,
  type RemoteReceptionInput,
  remoteReceptionSchema,
  signatureBytes,
} from "@/lib/validation/receptions";
import { orderIdSchema } from "@/lib/validation/tech";
import { transitionOrder } from "@/server/orders/actions";
import { requireAssignment } from "@/server/tech/assignment";

const copy = defineCopy({
  es: {
    notPending: "Esta orden ya no está pendiente de recepción.",
    notLead: "Solo el técnico líder puede registrar la firma en sitio.",
    signatureFailed: "No pudimos guardar la firma. Intente de nuevo.",
  },
  en: {
    notPending: "This order is no longer pending acceptance.",
    notLead: "Only the lead technician can record the on-site signature.",
    signatureFailed: "We could not save the signature. Try again.",
  },
});

const noticeCopy = defineCopy({
  es: {
    title: (number: string) => `El trabajo ${number} está listo para su recepción.`,
    body: "Revise el informe y registre su recepción en el portal.",
    cta: "Revisar y recibir",
  },
  en: {
    title: (number: string) => `Work order ${number} is ready for your acceptance.`,
    body: "Review the report and record your acceptance in the portal.",
    cta: "Review and accept",
  },
});

type ReceptionStatus = Result<{ status: "accepted" | "rejected" }>;

function refresh(orderId: string) {
  revalidatePath(`/tech/orders/${orderId}`);
  revalidatePath(`/tech/orders/${orderId}/sign`);
  revalidatePath(`/portal/receptions/${orderId}`);
  revalidatePath("/portal");
  revalidatePath("/tech");
}

/**
 * Avisos work_ready (correo e in_app) para los usuarios del cliente con work.accept y para los contactos con
 * receives_reports que tienen cuenta en el portal. Se llama después de verificar el permiso del técnico.
 */
async function notifyWorkReady(orderId: string): Promise<void> {
  const admin = createSupabaseAdminClient();
  const { data: order } = await admin
    .from("work_orders")
    .select("id, number, organization_id, client_id")
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return;
  const { data: organization } = await admin
    .from("organizations")
    .select("name")
    .eq("id", order.organization_id)
    .maybeSingle();

  const [{ data: grants }, { data: contacts }] = await Promise.all([
    admin
      .from("role_permissions")
      .select("role_id")
      .eq("organization_id", order.organization_id)
      .eq("permission_code", "work.accept")
      .eq("is_active", true),
    admin
      .from("client_contacts")
      .select("email")
      .eq("client_id", order.client_id)
      .eq("receives_reports", true)
      .eq("is_active", true),
  ]);
  const roleIds = (grants ?? []).map((row) => row.role_id);
  const { data: holders } = roleIds.length
    ? await admin.from("user_roles").select("user_id").in("role_id", roleIds).eq("is_active", true)
    : { data: [] };
  const holderIds = (holders ?? []).map((row) => row.user_id);
  const contactEmails = (contacts ?? []).map((row) => row.email).filter((e): e is string => !!e);

  const select = "id, email, locale";
  const [byRole, byContact] = await Promise.all([
    holderIds.length
      ? admin
          .from("profiles")
          .select(select)
          .eq("user_type", "client")
          .eq("client_id", order.client_id)
          .in("id", holderIds)
      : Promise.resolve({ data: [] }),
    contactEmails.length
      ? admin
          .from("profiles")
          .select(select)
          .eq("user_type", "client")
          .eq("client_id", order.client_id)
          .in("email", contactEmails)
      : Promise.resolve({ data: [] }),
  ]);
  const profiles = [
    ...new Map([...(byRole.data ?? []), ...(byContact.data ?? [])].map((p) => [p.id, p])).values(),
  ];
  if (profiles.length === 0) return;

  const site = siteEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const ctaUrl = `${site}/portal/receptions/${order.id}`;
  const organizationName = organization?.name ?? "";
  const rows = [];
  for (const profile of profiles) {
    const n = noticeCopy[resolveLocale(profile.locale)];
    const payload = await renderNotice({
      title: n.title(order.number),
      body: n.body,
      ctaLabel: n.cta,
      ctaUrl,
      organizationName,
    });
    const base = {
      organization_id: order.organization_id,
      user_id: profile.id,
      type: "work_ready",
      reference_table: "work_orders",
      reference_id: order.id,
    };
    rows.push({ ...base, channel: "email", payload });
    rows.push({
      ...base,
      channel: "in_app",
      payload: { work_order_id: order.id, number: order.number },
    });
  }
  await admin.from("notifications").insert(rows);
  await deliverPendingNotifications(admin);
}

/** completed → pending_acceptance, informe borrador y avisos work_ready al cliente. */
export async function requestReception(input: {
  orderId: string;
}): Promise<Result<{ status: OrderStatus }>> {
  const parsed = orderIdSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");
  if (!(await requireAssignment(parsed.data.orderId))) return fail("NOT_FOUND");

  const moved = await transitionOrder({ orderId: parsed.data.orderId, to: "pending_acceptance" });
  if (!moved.ok) return moved;
  // El estado ya cambió: un fallo del PDF o del correo no deshace la solicitud (el informe se puede regenerar).
  try {
    await generateAndStoreReport(parsed.data.orderId, "draft");
  } catch {
    // Sin registro de datos personales; el técnico puede regenerar el informe desde el endpoint.
  }
  await notifyWorkReady(parsed.data.orderId).catch(() => undefined);
  refresh(parsed.data.orderId);
  return moved;
}

/** Sube la firma con el cliente admin a signatures/{org}/{order}/{uuid}.png; null si falla. */
async function uploadSignature(
  orgId: string,
  orderId: string,
  dataUrl: string,
): Promise<string | null> {
  const path = signaturePath(orgId, orderId, randomUUID());
  const { error } = await createSupabaseAdminClient()
    .storage.from("signatures")
    .upload(path, signatureBytes(dataUrl), { contentType: "image/png", upsert: false });
  return error ? null : path;
}

async function removeSignature(path: string) {
  await createSupabaseAdminClient().storage.from("signatures").remove([path]);
}

async function finish(orderId: string, decision: string): Promise<ReceptionStatus> {
  const status = decision === "rejected" ? "rejected" : "accepted";
  if (status === "accepted") {
    try {
      await generateAndStoreReport(orderId, "final");
    } catch {
      // La recepción ya quedó registrada; el informe final se puede regenerar.
    }
  }
  refresh(orderId);
  return ok({ status });
}

function validationFailure(issues: { path: PropertyKey[]; message: string }[]) {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");
    fields[key] ??= issue.message;
  }
  return fail<never>("VALIDATION_FAILED", Object.values(fields)[0], fields);
}

/** Recepción remota del usuario del cliente con work.accept (record_reception). */
export async function submitRemoteReception(input: RemoteReceptionInput): Promise<ReceptionStatus> {
  const c = copy[resolveLocale(await getLocale())];
  await requireClient("work.accept");
  const parsed = remoteReceptionSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error.issues);
  const { orderId, decision, comment, signature, requestNext } = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data: order } = await supabase
    .from("work_orders")
    .select("id, organization_id, status")
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return fail("NOT_FOUND");
  if (order.status !== "pending_acceptance") return fail("PRECONDITION_FAILED", c.notPending);

  const path = await uploadSignature(order.organization_id, orderId, signature);
  if (!path) return fail("INTERNAL", c.signatureFailed);
  const { error } = await supabase.rpc("record_reception", {
    p_order: orderId,
    p_decision: decision,
    p_comment: comment ?? "",
    p_signature_path: path,
    p_request_next: requestNext,
  });
  if (error) {
    await removeSignature(path);
    if (error.code === "MM012") return fail("NOT_FOUND");
    if (error.code === "MM002") return fail("PRECONDITION_FAILED", c.notPending);
    return toResultError(error);
  }
  return finish(orderId, decision);
}

/** Firma en sitio en el teléfono del técnico líder (record_onsite_reception). */
export async function submitOnsiteReception(input: OnsiteReceptionInput): Promise<ReceptionStatus> {
  const c = copy[resolveLocale(await getLocale())];
  await requireInternal("orders.execute");
  const parsed = onsiteReceptionSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error.issues);
  const { orderId, decision, comment, signature, signerName } = parsed.data;
  const assigned = await requireAssignment(orderId);
  if (!assigned) return fail("NOT_FOUND");
  if (!assigned.isLead) return fail("FORBIDDEN", c.notLead);

  const path = await uploadSignature(assigned.orgId, orderId, signature);
  if (!path) return fail("INTERNAL", c.signatureFailed);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("record_onsite_reception", {
    p_order: orderId,
    p_decision: decision,
    p_comment: comment ?? "",
    p_signer_name: signerName,
    p_signature_path: path,
  });
  if (error) {
    await removeSignature(path);
    if (error.code === "MM012") return fail("FORBIDDEN", c.notLead);
    if (error.code === "MM002") return fail("PRECONDITION_FAILED", c.notPending);
    return toResultError(error);
  }
  return finish(orderId, decision);
}
