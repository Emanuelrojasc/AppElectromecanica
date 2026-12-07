// Compresión de fotos en el navegador antes de subirlas: lado mayor ≤ 1600 px, JPEG calidad 0.8. Sin librerías.

export type Size = { width: number; height: number };

/** Escala para que el lado mayor no pase de `max`; mantiene la proporción y nunca agranda. */
export function fitWithin(width: number, height: number, max = 1600): Size {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

type CompressOptions = { max?: number; quality?: number };

/** Reduce y recodifica la imagen como JPEG. Sin createImageBitmap lanza Error("IMAGE_UNSUPPORTED"). */
export async function compressImage(
  file: Blob,
  { max = 1600, quality = 0.8 }: CompressOptions = {},
): Promise<Blob> {
  if (typeof globalThis.createImageBitmap !== "function") throw new Error("IMAGE_UNSUPPORTED");
  const bitmap = await globalThis.createImageBitmap(file);
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, max);

    if (typeof globalThis.OffscreenCanvas === "function") {
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("IMAGE_UNSUPPORTED");
      context.drawImage(bitmap, 0, 0, width, height);
      return await canvas.convertToBlob({ type: "image/jpeg", quality });
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("IMAGE_UNSUPPORTED");
    context.drawImage(bitmap, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("IMAGE_UNSUPPORTED"))),
        "image/jpeg",
        quality,
      );
    });
  } finally {
    bitmap.close();
  }
}
