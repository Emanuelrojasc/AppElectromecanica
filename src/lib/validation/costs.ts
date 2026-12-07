import { z } from "zod";

// Tarifas, horas y facturación no fiscal (paso 56).
export const COST_MESSAGES = {
  user: "Elija el técnico.",
  hourlyCost: "Escriba una tarifa válida (0 o más), con hasta 2 decimales.",
  currency: "Elija la moneda.",
  hours: "Escriba las horas: más de 0 y hasta 9999,99, con hasta 2 decimales.",
  notAssigned: "El técnico no está asignado a esta orden.",
  amount: "Escriba un monto mayor que 0, con hasta 2 decimales.",
  externalInvoiceRef: "Escriba la referencia de la factura electrónica emitida fuera de MMI.",
  billedOn: "Indique la fecha de facturación.",
} as const;

export const COST_FIELD_MESSAGES: ReadonlySet<string> = new Set(Object.values(COST_MESSAGES));
export const COST_CURRENCIES = ["CRC", "USD"] as const;

/** "1 250,50" o "1250.50" → 1250.5; vacío o texto no numérico → NaN (lo rechaza z.number). */
const toNumber = (value: unknown) =>
  typeof value === "string"
    ? value.trim() === ""
      ? Number.NaN
      : Number(value.trim().replace(/\s/g, "").replace(",", "."))
    : value;

const twoDecimals = (value: number) => Number(value.toFixed(2)) === value;

const amount = (message: string, min: number, minInclusive: boolean, max: number) =>
  z.preprocess(
    toNumber,
    z
      .number(message)
      .refine((v) => (minInclusive ? v >= min : v > min), message)
      .refine((v) => v <= max, message)
      .refine(twoDecimals, message),
  );

export const costRateSchema = z.object({
  userId: z.uuid(COST_MESSAGES.user),
  hourlyCost: amount(COST_MESSAGES.hourlyCost, 0, true, 999_999_999_999.99),
  currency: z.enum(COST_CURRENCIES, COST_MESSAGES.currency),
});

export const laborSchema = z.object({
  orderId: z.uuid(),
  userId: z.uuid(COST_MESSAGES.user),
  hours: amount(COST_MESSAGES.hours, 0, false, 9999.99),
});

export const billingSchema = z.object({
  orderId: z.uuid(),
  amount: amount(COST_MESSAGES.amount, 0, false, 999_999_999_999.99),
  currency: z.enum(COST_CURRENCIES, COST_MESSAGES.currency),
  externalInvoiceRef: z
    .string(COST_MESSAGES.externalInvoiceRef)
    .trim()
    .min(1, COST_MESSAGES.externalInvoiceRef)
    .max(100, COST_MESSAGES.externalInvoiceRef),
  billedOn: z.string(COST_MESSAGES.billedOn).regex(/^\d{4}-\d{2}-\d{2}$/, COST_MESSAGES.billedOn),
});
