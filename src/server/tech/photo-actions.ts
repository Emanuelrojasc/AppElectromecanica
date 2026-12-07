"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { orderPhotoPath } from "@/lib/storage/paths";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  type OrderPhoto,
  orderIdSchema,
  type RegisterPhotoInput,
  registerPhotoSchema,
} from "@/lib/validation/tech";
import { requireAssignment } from "./assignment";

const copy = defineCopy({
  es: {
    gpsRequired:
      "Esta organización exige ubicación GPS en las fotos. Active la ubicación e intente de nuevo.",
  },
  en: {
    gpsRequired:
      "This organization requires GPS location on photos. Turn on location and try again.",
  },
});

const MAX_ACCURACY_M = 100;
const SIGNED_URL_SECONDS = 300;

/** URL firmada (cliente admin, tras verificar la asignación) para subir una foto de la orden. */
export async function requestPhotoUpload(input: {
  orderId: string;
}): Promise<Result<{ path: string; token: string }>> {
  const parsed = orderIdSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");
  const assigned = await requireAssignment(parsed.data.orderId);
  if (!assigned) return fail("NOT_FOUND");

  const path = orderPhotoPath(assigned.orgId, parsed.data.orderId, randomUUID(), "jpg");
  const { data, error } = await createSupabaseAdminClient()
    .storage.from("order-photos")
    .createSignedUploadUrl(path);
  if (error || !data) return fail("INTERNAL");
  return ok({ path: data.path, token: data.token });
}

/** Coordenadas y estado coherentes con el check de la tabla; el estado se recalcula con la precisión. */
function gpsFields(input: {
  latitude?: number | null;
  longitude?: number | null;
  accuracyM?: number | null;
  gpsStatus: OrderPhoto["gpsStatus"];
}) {
  const { latitude, longitude, accuracyM } = input;
  if (latitude != null && longitude != null && accuracyM != null) {
    return {
      latitude,
      longitude,
      accuracy_m: accuracyM,
      gps_status: accuracyM > MAX_ACCURACY_M ? ("inaccurate" as const) : ("ok" as const),
    };
  }
  const status = input.gpsStatus === "denied" ? "denied" : "unavailable";
  return { latitude: null, longitude: null, accuracy_m: null, gps_status: status } as const;
}

/** Registra la foto ya subida. Con gps_policy = 'required' y sin GPS el trigger responde MM005. */
export async function registerPhoto(input: RegisterPhotoInput): Promise<Result<{ id: string }>> {
  const c = copy[resolveLocale(await getLocale())];
  const parsed = registerPhotoSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");
  const { orderId, path, moment, description, stepId, takenAt } = parsed.data;
  const assigned = await requireAssignment(orderId);
  if (!assigned) return fail("NOT_FOUND");

  // Solo rutas emitidas por requestPhotoUpload para esta orden (no la carpeta de evidencias de seguridad).
  const prefix = `${assigned.orgId}/${orderId}/`;
  const file = path.slice(prefix.length);
  if (!path.startsWith(prefix) || file.includes("/")) return fail("VALIDATION_FAILED");

  const supabase = await createSupabaseServerClient();
  let equipmentId: string | null = null;
  if (stepId) {
    const { data: step } = await supabase
      .from("work_order_checklist_steps")
      .select("work_order_equipment_id")
      .eq("id", stepId)
      .eq("work_order_id", orderId)
      .maybeSingle();
    if (!step) return fail("NOT_FOUND");
    equipmentId = step.work_order_equipment_id;
  }

  const { data, error } = await supabase
    .from("work_order_photos")
    .insert({
      organization_id: assigned.orgId,
      work_order_id: orderId,
      work_order_equipment_id: equipmentId,
      step_id: stepId ?? null,
      storage_path: path,
      moment,
      description: description ?? null,
      taken_by: assigned.ctx.profile.id,
      ...(takenAt ? { taken_at: takenAt } : {}),
      ...gpsFields(parsed.data),
    })
    .select("id")
    .single();

  if (error || !data) {
    // Permiso y asignación verificados: se borra el archivo huérfano de la foto rechazada.
    await createSupabaseAdminClient().storage.from("order-photos").remove([path]);
    if (error?.code === "MM005") return fail("PRECONDITION_FAILED", c.gpsRequired);
    return toResultError(error ?? {});
  }
  revalidatePath(`/tech/orders/${orderId}`);
  return ok({ id: data.id });
}

/** Fotos activas de la orden con URL firmada por 5 minutos (RLS de la tabla y de Storage). */
export async function photoUrls(input: { orderId: string }): Promise<Result<OrderPhoto[]>> {
  const parsed = orderIdSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");
  if (!(await requireAssignment(parsed.data.orderId))) return fail("NOT_FOUND");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_order_photos")
    .select("id, storage_path, moment, description, step_id, gps_status, taken_at")
    .eq("work_order_id", parsed.data.orderId)
    .eq("is_active", true)
    .order("taken_at");
  if (error) return toResultError(error);
  if (!data || data.length === 0) return ok([]);

  const { data: signed } = await supabase.storage.from("order-photos").createSignedUrls(
    data.map((row) => row.storage_path),
    SIGNED_URL_SECONDS,
  );
  const urlByPath = new Map((signed ?? []).map((item) => [item.path, item.signedUrl]));
  return ok(
    data.map((row) => ({
      id: row.id,
      url: urlByPath.get(row.storage_path) ?? null,
      moment: row.moment,
      description: row.description,
      stepId: row.step_id,
      gpsStatus: row.gps_status,
      takenAt: row.taken_at,
    })),
  );
}
