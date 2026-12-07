// Límite de intentos por clave (paso 68) sobre public.hit_rate_limit, que solo service_role puede ejecutar.
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Registra un intento para `key` en la ventana actual de `windowSeconds` y devuelve true si sigue dentro de `limit`.
 * Si el RPC falla, deja pasar la solicitud y registra un aviso: la disponibilidad del login pesa más que el bloqueo
 * ante una falla de la base (blueprint.md §20.3). Nunca registra la clave, que lleva IP y correo.
 */
export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  try {
    const { data, error } = await createSupabaseAdminClient().rpc("hit_rate_limit", {
      p_key: key,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    if (error) {
      console.warn("rate_limit_unavailable", { code: error.code });
      return true;
    }
    return data !== false;
  } catch {
    console.warn("rate_limit_unavailable", { code: "exception" });
    return true;
  }
}
