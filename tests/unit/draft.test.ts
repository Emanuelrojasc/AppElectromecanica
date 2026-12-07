import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, unknown>();

vi.mock("idb-keyval", () => ({
  get: async (key: string) => store.get(key),
  set: async (key: string, value: unknown) => {
    store.set(key, value);
  },
  del: async (key: string) => {
    store.delete(key);
  },
  update: async (key: string, updater: (old: unknown) => unknown) => {
    store.set(key, updater(store.get(key)));
  },
}));

const { clearDraft, enqueuePhoto, listQueuedPhotos, loadDraft, removeQueuedPhoto, saveDraft } =
  await import("@/lib/tech/draft");

const photo = (id: string) => ({
  id,
  orderId: "order-1",
  blob: new Blob(["x"], { type: "image/jpeg" }),
  moment: "before" as const,
  takenAt: "2026-12-06T15:00:00.000Z",
});

describe("borrador local del wizard", () => {
  beforeEach(() => {
    store.clear();
  });

  it("dos saveDraft con campos distintos quedan fusionados", async () => {
    await saveDraft("order-1", { safety: { a: "confirmado" } });
    await saveDraft("order-1", { activities: ["Limpieza"] });
    expect(await loadDraft("order-1")).toEqual({
      safety: { a: "confirmado" },
      activities: ["Limpieza"],
    });
  });

  it("una clave repetida toma el valor más reciente", async () => {
    await saveDraft("order-1", { notes: "uno" });
    await saveDraft("order-1", { notes: "dos" });
    expect(await loadDraft("order-1")).toEqual({ notes: "dos" });
  });

  it("clearDraft borra solo el borrador de esa orden", async () => {
    await saveDraft("order-1", { notes: "uno" });
    await saveDraft("order-2", { notes: "otra" });
    await clearDraft("order-1");
    expect(await loadDraft("order-1")).toBeUndefined();
    expect(await loadDraft("order-2")).toEqual({ notes: "otra" });
  });

  it("sin borrador loadDraft devuelve undefined", async () => {
    expect(await loadDraft("order-x")).toBeUndefined();
  });
});

describe("cola de fotos", () => {
  beforeEach(() => {
    store.clear();
  });

  it("encola dos fotos, quita una y queda solo la otra", async () => {
    await enqueuePhoto(photo("p1"));
    await enqueuePhoto(photo("p2"));
    await removeQueuedPhoto("p1");
    const queued = await listQueuedPhotos();
    expect(queued.map((item) => item.id)).toEqual(["p2"]);
  });

  it("encolar el mismo id dos veces no duplica la foto", async () => {
    await enqueuePhoto(photo("p1"));
    await enqueuePhoto(photo("p1"));
    expect(await listQueuedPhotos()).toHaveLength(1);
  });

  it("la cola vacía devuelve una lista vacía", async () => {
    expect(await listQueuedPhotos()).toEqual([]);
  });
});
