import type { QuoteItemKind, QuoteStatus } from "@/lib/validation/quotes";

// Etiquetas de estado y tipo de ítem de las cotizaciones, compartidas por /quotes y el portal.
export const quoteStatusLabel: Record<QuoteStatus, { es: string; en: string }> = {
  draft: { es: "Borrador", en: "Draft" },
  sent: { es: "Enviada", en: "Sent" },
  approved: { es: "Aprobada", en: "Approved" },
  rejected: { es: "Rechazada", en: "Rejected" },
  expired: { es: "Vencida", en: "Expired" },
};

export const quoteItemKindLabel: Record<QuoteItemKind, { es: string; en: string }> = {
  labor: { es: "Mano de obra", en: "Labor" },
  part: { es: "Repuesto", en: "Part" },
  other: { es: "Otro", en: "Other" },
};

/** Fecha y hora actuales en America/Costa_Rica con el formato de `<input type="datetime-local">`. */
export function crNowLocal(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Costa_Rica",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}
