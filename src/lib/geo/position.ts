// Ubicación del dispositivo para las fotos de campo. Solo navegador; nunca lanza: devuelve un estado.

/** Precisión máxima (metros) para considerar la ubicación confiable; igual al check de work_order_photos. */
export const MAX_ACCURACY_M = 100;

export type GeoPosition =
  | { status: "ok" | "inaccurate"; latitude: number; longitude: number; accuracyM: number }
  | { status: "denied" | "unavailable" };

/** Clasifica una lectura: precisión > 100 m → inaccurate (conserva las coordenadas). */
export function classifyPosition(
  latitude: number,
  longitude: number,
  accuracy: number,
): GeoPosition {
  return {
    status: accuracy > MAX_ACCURACY_M ? "inaccurate" : "ok",
    latitude,
    longitude,
    accuracyM: accuracy,
  };
}

/**
 * Pide la ubicación con alta precisión. PERMISSION_DENIED → denied; otro error, timeout o navegador sin
 * geolocalización → unavailable.
 */
export function getPosition(timeoutMs = 10000): Promise<GeoPosition> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.resolve({ status: "unavailable" });
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: GeoPosition) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    // Algunos navegadores nunca llaman a ningún callback si el permiso queda sin responder.
    const timer = setTimeout(() => finish({ status: "unavailable" }), timeoutMs + 1000);
    navigator.geolocation.getCurrentPosition(
      (position) =>
        finish(
          classifyPosition(
            position.coords.latitude,
            position.coords.longitude,
            position.coords.accuracy,
          ),
        ),
      (error) =>
        finish({ status: error.code === error.PERMISSION_DENIED ? "denied" : "unavailable" }),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 },
    );
  });
}
