// Validación en vivo de mediciones contra el rango del paso del snapshot (cp_min / cp_max). Funciones puras.

export type RangeResult = "ok" | "low" | "high" | "invalid" | "empty";

/** Convierte "95,5" o "95.5" a número; undefined si no es un número válido. */
export function parseDecimal(raw: string): number | undefined {
  const text = raw.trim().replace(",", ".");
  if (!/^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(text)) return undefined;
  const value = Number(text);
  return Number.isFinite(value) ? value : undefined;
}

export function evaluateRange(raw: string, min: number | null, max: number | null): RangeResult {
  if (raw.trim() === "") return "empty";
  const value = parseDecimal(raw);
  if (value === undefined) return "invalid";
  if (min !== null && value < min) return "low";
  if (max !== null && value > max) return "high";
  return "ok";
}

function formatLimit(value: number, locale: "es" | "en"): string {
  const text = String(value);
  return locale === "es" ? text.replace(".", ",") : text;
}

/** Mensaje visible para el resultado; cadena vacía cuando no hay nada que advertir. */
export function rangeMessage(
  result: RangeResult,
  min: number | null,
  max: number | null,
  unit: string | null,
  locale: "es" | "en",
): string {
  const suffix = unit ? ` ${unit}` : "";
  if (result === "low" && min !== null) {
    return locale === "es"
      ? `Fuera de rango: mínimo ${formatLimit(min, locale)}${suffix}.`
      : `Out of range: minimum ${formatLimit(min, locale)}${suffix}.`;
  }
  if (result === "high" && max !== null) {
    return locale === "es"
      ? `Fuera de rango: máximo ${formatLimit(max, locale)}${suffix}.`
      : `Out of range: maximum ${formatLimit(max, locale)}${suffix}.`;
  }
  if (result === "invalid")
    return locale === "es" ? "Ingrese un número válido." : "Enter a valid number.";
  return "";
}
