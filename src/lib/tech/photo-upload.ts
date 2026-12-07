// Envío de una foto de campo (URL firmada → Storage → registro) y reintento de la cola local. Solo navegador.
import type { Result } from "@/lib/result";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { RegisterPhotoInput } from "@/lib/validation/tech";
import { listQueuedPhotos, type QueuedPhoto, removeQueuedPhoto } from "./draft";

export type PhotoActions = {
  requestPhotoUpload: (input: {
    orderId: string;
  }) => Promise<Result<{ path: string; token: string }>>;
  registerPhoto: (input: RegisterPhotoInput) => Promise<Result<{ id: string }>>;
};

export type SendOutcome =
  | { status: "saved" }
  | { status: "queued" }
  | { status: "failed"; message: string };

/** Sube y registra una foto. Sin red (o si la llamada no llega) devuelve "queued" para reintentar después. */
export async function sendPhoto(item: QueuedPhoto, actions: PhotoActions): Promise<SendOutcome> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return { status: "queued" };
  try {
    const signed = await actions.requestPhotoUpload({ orderId: item.orderId });
    if (!signed.ok) return { status: "failed", message: signed.error.message };

    const { error } = await getSupabaseBrowserClient()
      .storage.from("order-photos")
      .uploadToSignedUrl(signed.data.path, signed.data.token, item.blob, {
        contentType: "image/jpeg",
      });
    if (error) return { status: "queued" };

    const registered = await actions.registerPhoto({
      orderId: item.orderId,
      path: signed.data.path,
      moment: item.moment,
      description: item.description ?? undefined,
      stepId: item.stepId ?? null,
      latitude: item.latitude ?? null,
      longitude: item.longitude ?? null,
      accuracyM: item.accuracyM ?? null,
      gpsStatus: item.gpsStatus ?? "unavailable",
      takenAt: item.takenAt,
    });
    if (!registered.ok) return { status: "failed", message: registered.error.message };
    return { status: "saved" };
  } catch {
    // La server action no respondió (red caída a mitad del envío).
    return { status: "queued" };
  }
}

/**
 * Reintenta, en orden, las fotos en cola de la orden. Una enviada o rechazada por el servidor sale de la cola;
 * ante la primera falla de red se detiene. Devuelve cuántas se guardaron.
 */
export async function flushPhotoQueue(orderId: string, actions: PhotoActions): Promise<number> {
  const queued = (await listQueuedPhotos()).filter((photo) => photo.orderId === orderId);
  let saved = 0;
  for (const photo of queued) {
    const outcome = await sendPhoto(photo, actions);
    if (outcome.status === "queued") break;
    await removeQueuedPhoto(photo.id);
    if (outcome.status === "saved") saved += 1;
  }
  return saved;
}
