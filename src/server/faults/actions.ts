"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { requireClient } from "@/lib/auth/guards";
import { deliverPendingNotifications } from "@/lib/email/send";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { orderPhotoPath } from "@/lib/storage/paths";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { FAULT_MESSAGES, type FaultReportInput, faultReportSchema } from "@/lib/validation/faults";

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
};

/**
 * Reporte de falla del usuario del cliente. Exige fault_reports.create; inserta con la sesión (RLS P3), sube
 * las fotos con el cliente admin a order-photos/{org}/{fault_report_id}/{uuid}.{ext} y envía los avisos.
 */
export async function createFaultReport(input: FaultReportInput): Promise<Result<{ id: string }>> {
  const ctx = await requireClient();
  if (!ctx.org || !ctx.profile.client_id || !ctx.can("fault_reports.create")) {
    return fail("NOT_FOUND");
  }
  const parsed = faultReportSchema.safeParse(input);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues)
      fields[String(issue.path[0] ?? "form")] ??= issue.message;
    const t = await getTranslations("errors");
    return fail("VALIDATION_FAILED", t("VALIDATION_FAILED"), fields);
  }
  const data = parsed.data;
  const supabase = await createSupabaseServerClient();

  // El equipo, si se eligió, debe ser de la sede elegida (RLS ya limita a equipos del propio cliente).
  if (data.equipmentId) {
    const { data: equipment } = await supabase
      .from("equipment")
      .select("id")
      .eq("id", data.equipmentId)
      .eq("site_id", data.siteId)
      .maybeSingle();
    if (!equipment) {
      const t = await getTranslations("errors");
      return fail("VALIDATION_FAILED", t("VALIDATION_FAILED"), {
        equipmentId: FAULT_MESSAGES.equipment,
      });
    }
  }

  const id = randomUUID();
  const { error } = await supabase.from("fault_reports").insert({
    id,
    organization_id: ctx.org.id,
    client_id: ctx.profile.client_id,
    site_id: data.siteId,
    equipment_id: data.equipmentId ?? null,
    description: data.description,
    urgency: data.urgency,
  });
  if (error) {
    if (error.code === "23503") return fail("NOT_FOUND");
    return toResultError(error);
  }

  // Permiso verificado e inserción hecha con la sesión: recién ahora el cliente admin.
  const admin = createSupabaseAdminClient();
  const paths: string[] = [];
  for (const photo of data.photos) {
    const path = orderPhotoPath(ctx.org.id, id, randomUUID(), EXTENSIONS[photo.type] ?? "jpg");
    const upload = await admin.storage
      .from("order-photos")
      .upload(path, photo, { contentType: photo.type, upsert: false });
    if (!upload.error) paths.push(path);
  }
  if (paths.length > 0) {
    await admin.from("fault_reports").update({ photo_paths: paths }).eq("id", id);
  }

  await deliverPendingNotifications(admin);
  revalidatePath("/portal");
  return ok({ id });
}
