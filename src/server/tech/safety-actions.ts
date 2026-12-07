"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import type { SessionContext } from "@/lib/auth/session";
import type { OrderStatus } from "@/lib/orders/state-machine";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { safetyEvidencePath } from "@/lib/storage/paths";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  type EvidenceUploadInput,
  evidenceUploadSchema,
  orderIdSchema,
  type SafetyResultInput,
  type StopWorkInput,
  safetyResultSchema,
  stopWorkSchema,
} from "@/lib/validation/tech";
import { transitionOrder } from "@/server/orders/actions";

const copy = defineCopy({
  es: { evidence: "Adjunte la evidencia de este paso.", response: "Responda este paso." },
  en: { evidence: "Attach the evidence for this step.", response: "Answer this step." },
});

type Assigned = { ctx: SessionContext; orgId: string; isLead: boolean };

/** Exige orders.execute y una asignación activa del usuario en la orden (consulta con la sesión). */
async function requireAssignment(orderId: string): Promise<Assigned | null> {
  const ctx = await requireInternal();
  if (!ctx.org || !ctx.can("orders.execute")) return null;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("work_order_assignments")
    .select("organization_id, is_lead")
    .eq("work_order_id", orderId)
    .eq("user_id", ctx.profile.id)
    .eq("is_active", true)
    .maybeSingle();
  return data ? { ctx, orgId: data.organization_id, isLead: data.is_lead } : null;
}

function refresh(orderId: string) {
  revalidatePath(`/tech/orders/${orderId}`);
  revalidatePath("/tech");
}

/** URL firmada (cliente admin) para subir la evidencia de un paso de seguridad. */
export async function requestEvidenceUpload(
  input: EvidenceUploadInput,
): Promise<Result<{ path: string; token: string }>> {
  const parsed = evidenceUploadSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");
  const assigned = await requireAssignment(parsed.data.orderId);
  if (!assigned) return fail("NOT_FOUND");

  const path = safetyEvidencePath(
    assigned.orgId,
    parsed.data.orderId,
    parsed.data.safetyStepId,
    randomUUID(),
  );
  const { data, error } = await createSupabaseAdminClient()
    .storage.from("order-photos")
    .createSignedUploadUrl(path);
  if (error || !data) return fail("INTERNAL");
  return ok({ path: data.path, token: data.token });
}

/** Registra la respuesta de un paso de seguridad; con requires_evidence exige la ruta de la evidencia. */
export async function recordSafetyResult(input: SafetyResultInput): Promise<Result<void>> {
  const c = copy[resolveLocale(await getLocale())];
  const parsed = safetyResultSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED", c.response, { response: c.response });
  const { orderId, safetyStepId, response, evidencePath } = parsed.data;
  const assigned = await requireAssignment(orderId);
  if (!assigned) return fail("NOT_FOUND");

  const supabase = await createSupabaseServerClient();
  const { data: step } = await supabase
    .from("work_order_safety_steps")
    .select("id, requires_evidence")
    .eq("id", safetyStepId)
    .eq("work_order_id", orderId)
    .maybeSingle();
  if (!step) return fail("NOT_FOUND");

  // La evidencia debe ser una ruta emitida por requestEvidenceUpload para este mismo paso.
  const prefix = `${assigned.orgId}/${orderId}/safety/${safetyStepId}-`;
  const evidence = evidencePath?.startsWith(prefix) ? evidencePath : undefined;
  if (step.requires_evidence && !evidence) {
    return fail("VALIDATION_FAILED", c.evidence, { evidence: c.evidence });
  }

  const { error } = await supabase.from("work_order_safety_results").upsert(
    {
      organization_id: assigned.orgId,
      work_order_id: orderId,
      safety_step_id: safetyStepId,
      response,
      evidence_path: evidence ?? null,
      responsible_id: assigned.ctx.profile.id,
    },
    { onConflict: "safety_step_id" },
  );
  if (error) return toResultError(error);
  refresh(orderId);
  return ok();
}

async function moveTo(orderId: string, to: OrderStatus): Promise<Result<{ status: OrderStatus }>> {
  const result = await transitionOrder({ orderId, to });
  if (result.ok) refresh(orderId);
  return result;
}

/** scheduled / rejected → in_progress; el trigger exige la seguridad crítica respondida (MM002). */
export async function startWork(input: {
  orderId: string;
}): Promise<Result<{ status: OrderStatus }>> {
  const parsed = orderIdSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");
  if (!(await requireAssignment(parsed.data.orderId))) return fail("NOT_FOUND");
  return moveTo(parsed.data.orderId, "in_progress");
}

/** Detiene el trabajo: transición a stopped, registro del paro y aviso in-app a los líderes. */
export async function stopWork(input: StopWorkInput): Promise<Result<{ status: OrderStatus }>> {
  const parsed = stopWorkSchema.safeParse(input);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "";
    return fail("VALIDATION_FAILED", message, { reason: message });
  }
  const { orderId, reason, unsafeCondition } = parsed.data;
  const assigned = await requireAssignment(orderId);
  if (!assigned) return fail("NOT_FOUND");

  const moved = await transitionOrder({ orderId, to: "stopped" });
  if (!moved.ok) return moved;

  const supabase = await createSupabaseServerClient();
  const { data: stop, error } = await supabase
    .from("work_order_stops")
    .insert({
      organization_id: assigned.orgId,
      work_order_id: orderId,
      reason,
      unsafe_condition: unsafeCondition ?? null,
    })
    .select("id")
    .single();
  if (error || !stop) return toResultError(error ?? {});

  // Permiso y asignación verificados: el cliente admin crea los avisos (authenticated no inserta avisos).
  const admin = createSupabaseAdminClient();
  const [{ data: leads }, { data: leaders }] = await Promise.all([
    admin
      .from("work_order_assignments")
      .select("user_id")
      .eq("work_order_id", orderId)
      .eq("is_lead", true)
      .eq("is_active", true),
    admin
      .from("user_roles")
      .select("user_id, roles!inner(system_key)")
      .eq("organization_id", assigned.orgId)
      .eq("is_active", true)
      .eq("roles.system_key", "leader"),
  ]);
  const recipients = new Set(
    [...(leads ?? []), ...(leaders ?? [])]
      .map((row) => row.user_id)
      .filter((id) => id !== assigned.ctx.profile.id),
  );
  if (recipients.size > 0) {
    await admin.from("notifications").insert(
      [...recipients].map((userId) => ({
        organization_id: assigned.orgId,
        user_id: userId,
        type: "work_stopped",
        reference_table: "work_order_stops",
        reference_id: stop.id,
        payload: { work_order_id: orderId, reason, unsafe_condition: unsafeCondition ?? null },
        channel: "in_app",
      })),
    );
  }

  refresh(orderId);
  return moved;
}

/** Reanuda: cierra el paro abierto (resumed_at) y vuelve a in_progress. */
export async function resumeWork(input: {
  orderId: string;
}): Promise<Result<{ status: OrderStatus }>> {
  const parsed = orderIdSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");
  if (!(await requireAssignment(parsed.data.orderId))) return fail("NOT_FOUND");

  const moved = await moveTo(parsed.data.orderId, "in_progress");
  if (!moved.ok) return moved;
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("work_order_stops")
    .update({ resumed_at: new Date().toISOString() })
    .eq("work_order_id", parsed.data.orderId)
    .is("resumed_at", null);
  return moved;
}
