import { z } from "zod";
import { crToday } from "./equipment";

// Cotizaciones y autorización directa (paso 54).
export const QUOTE_MESSAGES = {
  client: "Elija el cliente.",
  description: "Describa el trabajo cotizado.",
  currency: "Elija la moneda.",
  validUntil: "Indique una fecha de vigencia de hoy en adelante.",
  itemDescription: "Describa el ítem.",
  quantity: "Escriba una cantidad mayor que 0, con hasta 2 decimales.",
  unitPrice: "Escriba un precio válido (0 o más), con hasta 2 decimales.",
  part: "Elija el repuesto.",
  items: "Agregue al menos un ítem.",
  actor: "Indique quién autoriza.",
  authorizedAt: "Indique la fecha y hora de la autorización.",
  acceptedText: "Escriba el texto que aceptó el cliente.",
  qualifiedAuthorizer: "Indique el autorizador calificado.",
} as const;

export const QUOTE_CURRENCIES = ["CRC", "USD"] as const;
export const QUOTE_ITEM_KINDS = ["labor", "part", "other"] as const;
export const QUOTE_STATUSES = ["draft", "sent", "approved", "rejected", "expired"] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];
export type QuoteItemKind = (typeof QUOTE_ITEM_KINDS)[number];

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

/** "1 250,50" o "1250.50" → 1250.5; texto no numérico → NaN (lo rechaza z.number). */
const toNumber = (value: unknown) =>
  typeof value === "string" ? Number(value.trim().replace(/\s/g, "").replace(",", ".")) : value;

const twoDecimals = (value: number) => Number(value.toFixed(2)) === value;

/** AAAA-MM-DD más n días (aritmética de calendario, sin zona horaria). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const createQuoteSchema = z.object({
  clientId: z.uuid(QUOTE_MESSAGES.client),
  workOrderId: z.preprocess(emptyToUndefined, z.uuid().optional()),
  equipmentId: z.preprocess(emptyToUndefined, z.uuid().optional()),
  description: z
    .string(QUOTE_MESSAGES.description)
    .trim()
    .min(1, QUOTE_MESSAGES.description)
    .max(2000),
  currency: z.enum(QUOTE_CURRENCIES, QUOTE_MESSAGES.currency),
  validUntil: z
    .string(QUOTE_MESSAGES.validUntil)
    .regex(/^\d{4}-\d{2}-\d{2}$/, QUOTE_MESSAGES.validUntil)
    .refine((value) => value >= crToday(), QUOTE_MESSAGES.validUntil),
});

export type CreateQuoteInput = z.input<typeof createQuoteSchema>;

export const quoteItemSchema = z
  .object({
    kind: z.enum(QUOTE_ITEM_KINDS),
    partId: z.preprocess(emptyToUndefined, z.uuid(QUOTE_MESSAGES.part).optional()),
    description: z
      .string(QUOTE_MESSAGES.itemDescription)
      .trim()
      .min(1, QUOTE_MESSAGES.itemDescription)
      .max(500),
    quantity: z.preprocess(
      toNumber,
      z
        .number(QUOTE_MESSAGES.quantity)
        .gt(0, QUOTE_MESSAGES.quantity)
        .max(99_999_999.99, QUOTE_MESSAGES.quantity)
        .refine(twoDecimals, QUOTE_MESSAGES.quantity),
    ),
    unitPrice: z.preprocess(
      toNumber,
      z
        .number(QUOTE_MESSAGES.unitPrice)
        .min(0, QUOTE_MESSAGES.unitPrice)
        .max(999_999_999_999.99, QUOTE_MESSAGES.unitPrice)
        .refine(twoDecimals, QUOTE_MESSAGES.unitPrice),
    ),
    isTaxExempt: z.boolean().default(false),
  })
  .refine((item) => item.kind !== "part" || item.partId, {
    message: QUOTE_MESSAGES.part,
    path: ["partId"],
  });

export const saveQuoteItemsSchema = z.object({
  quoteId: z.uuid(),
  items: z.array(quoteItemSchema).min(1, QUOTE_MESSAGES.items).max(100),
});

export type QuoteItemInput = z.input<typeof quoteItemSchema>;
export type SaveQuoteItemsInput = z.input<typeof saveQuoteItemsSchema>;

/** Fecha y hora de `<input type="datetime-local">`, interpretada en America/Costa_Rica (UTC−6). */
const crDateTime = z.preprocess(
  (value) => {
    const empty = emptyToUndefined(value);
    if (typeof empty !== "string") return empty;
    const local = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.exec(empty.trim());
    if (!local) return empty.trim();
    return `${empty.trim()}${local[1] ? "" : ":00"}-06:00`;
  },
  z.iso.datetime({ offset: true, message: QUOTE_MESSAGES.authorizedAt }),
);

export const authorizeWorkSchema = z
  .object({
    actor: z.string(QUOTE_MESSAGES.actor).trim().min(1, QUOTE_MESSAGES.actor).max(200),
    authorizedAt: crDateTime,
    acceptedText: z
      .string(QUOTE_MESSAGES.acceptedText)
      .trim()
      .min(1, QUOTE_MESSAGES.acceptedText)
      .max(4000),
    evidence: z.preprocess(emptyToUndefined, z.string().trim().max(500).optional()),
    energized: z.boolean().default(false),
    qualifiedAuthorizer: z.preprocess(emptyToUndefined, z.string().trim().max(200).optional()),
  })
  .refine((data) => !data.energized || data.qualifiedAuthorizer, {
    message: QUOTE_MESSAGES.qualifiedAuthorizer,
    path: ["qualifiedAuthorizer"],
  });

export type AuthorizeWorkInput = z.input<typeof authorizeWorkSchema>;

/** Primer mensaje por campo de un error de zod (la ruta se une con puntos: "items.0.quantity"). */
export function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const fields: Record<string, string> = {};
  for (const issue of issues) fields[issue.path.map(String).join(".") || "form"] ??= issue.message;
  return fields;
}
