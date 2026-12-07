// Borrador local del wizard del técnico y cola de fotos pendientes, en IndexedDB (idb-keyval). Solo navegador.
import { del, get, update } from "idb-keyval";

/** Respuestas del wizard aún no confirmadas por el servidor; cada paso guarda sus propias claves. */
export type Draft = Record<string, unknown>;

export type QueuedPhoto = {
  id: string;
  orderId: string;
  blob: Blob;
  moment: "before" | "during" | "after";
  stepId?: string | null;
  workOrderEquipmentId?: string | null;
  description?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  accuracyM?: number | null;
  gpsStatus?: "ok" | "denied" | "unavailable" | "inaccurate";
  takenAt: string;
};

const PHOTO_QUEUE = "photo-queue";
const draftKey = (orderId: string) => `draft:${orderId}`;

/** Fusiona `patch` con el borrador existente de la orden. */
export async function saveDraft(orderId: string, patch: Draft): Promise<void> {
  await update<Draft>(draftKey(orderId), (current) => ({ ...(current ?? {}), ...patch }));
}

export async function loadDraft(orderId: string): Promise<Draft | undefined> {
  return get<Draft>(draftKey(orderId));
}

export async function clearDraft(orderId: string): Promise<void> {
  await del(draftKey(orderId));
}

export async function enqueuePhoto(item: QueuedPhoto): Promise<void> {
  await update<QueuedPhoto[]>(PHOTO_QUEUE, (current) => [
    ...(current ?? []).filter((photo) => photo.id !== item.id),
    item,
  ]);
}

export async function listQueuedPhotos(): Promise<QueuedPhoto[]> {
  return (await get<QueuedPhoto[]>(PHOTO_QUEUE)) ?? [];
}

export async function removeQueuedPhoto(id: string): Promise<void> {
  await update<QueuedPhoto[]>(PHOTO_QUEUE, (current) =>
    (current ?? []).filter((photo) => photo.id !== id),
  );
}
