// Instrumentación de Next.js (paso 69): todo error de servidor capturado sale como una línea JSON de log().
import type { Instrumentation } from "next";
import { log } from "@/lib/log";

export function register() {}

/**
 * Ruta sin query string (puede traer códigos de recuperación o tokens de invitación), método, tipo de ruta y digest;
 * nunca el mensaje ni el stack, que pueden llevar datos personales.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String(error.digest)
      : undefined;
  log("error", "request.error", {
    path: request.path.split("?")[0],
    method: request.method,
    routeType: context.routeType,
    digest,
  });
};
