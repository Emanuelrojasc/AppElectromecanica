import { afterEach, describe, expect, it, vi } from "vitest";
import { compressImage, fitWithin } from "@/lib/images/compress";

describe("fitWithin", () => {
  it("reduce una foto horizontal a 1600 de ancho", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 });
  });

  it("reduce una foto vertical a 1600 de alto", () => {
    expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: 1600 });
  });

  it("no agranda una foto pequeña", () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("respeta un máximo distinto", () => {
    expect(fitWithin(1000, 500, 500)).toEqual({ width: 500, height: 250 });
  });
});

describe("compressImage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sin createImageBitmap rechaza con IMAGE_UNSUPPORTED", async () => {
    vi.stubGlobal("createImageBitmap", undefined);
    await expect(compressImage(new Blob(["x"], { type: "image/png" }))).rejects.toThrow(
      "IMAGE_UNSUPPORTED",
    );
  });

  it("con OffscreenCanvas reduce y devuelve un JPEG", async () => {
    const close = vi.fn();
    const drawImage = vi.fn();
    const convertToBlob = vi.fn(async () => new Blob(["jpeg"], { type: "image/jpeg" }));
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({ width: 4000, height: 3000, close })),
    );
    vi.stubGlobal(
      "OffscreenCanvas",
      vi.fn(function fakeOffscreenCanvas(
        this: Record<string, unknown>,
        width: number,
        height: number,
      ) {
        this.width = width;
        this.height = height;
        this.getContext = () => ({ drawImage });
        this.convertToBlob = convertToBlob;
      }),
    );

    const blob = await compressImage(new Blob(["x"], { type: "image/png" }));

    expect(blob.type).toBe("image/jpeg");
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1600, 1200);
    expect(convertToBlob).toHaveBeenCalledWith({ type: "image/jpeg", quality: 0.8 });
    expect(close).toHaveBeenCalled();
  });
});
