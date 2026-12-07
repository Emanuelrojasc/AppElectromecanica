import { z } from "zod";

// Catálogo de repuestos (paso 51): alta y edición desde /parts.
export const PART_MESSAGES = {
  code: "Escriba el código del repuesto.",
  name: "Escriba el nombre del repuesto.",
  unit: "Escriba la unidad, por ejemplo: unidad, metro.",
  salePrice: "Escriba un precio de venta válido (0 o más).",
  unitCost: "Escriba un costo válido (0 o más) o deje el campo vacío.",
  currency: "Elija la moneda.",
  duplicate: "Ya existe un repuesto con ese código.",
} as const;

export const PART_FIELD_MESSAGES: ReadonlySet<string> = new Set(Object.values(PART_MESSAGES));

export const PART_CURRENCIES = ["CRC", "USD"] as const;

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

/** "1 250,50" o "1250.50" → 1250.5; "" → undefined; texto no numérico → NaN (lo rechaza z.number). */
const toMoney = (value: unknown) => {
  const empty = emptyToUndefined(value);
  if (typeof empty !== "string") return empty;
  return Number(empty.trim().replace(/\s/g, "").replace(",", "."));
};

/** Monto de 0 o más con hasta 2 decimales. */
const money = (message: string) =>
  z
    .number(message)
    .min(0, message)
    .max(999_999_999_999.99, message)
    .refine((value) => Number(value.toFixed(2)) === value, message);

export const partSchema = z.object({
  partId: z.preprocess(emptyToUndefined, z.uuid().optional()),
  code: z.string(PART_MESSAGES.code).trim().min(1, PART_MESSAGES.code).max(40),
  name: z.string(PART_MESSAGES.name).trim().min(1, PART_MESSAGES.name).max(200),
  unit: z.string(PART_MESSAGES.unit).trim().min(1, PART_MESSAGES.unit).max(40),
  salePrice: z.preprocess(toMoney, money(PART_MESSAGES.salePrice)),
  currency: z.enum(PART_CURRENCIES, PART_MESSAGES.currency),
  unitCost: z.preprocess(toMoney, money(PART_MESSAGES.unitCost).optional()),
});

export type PartInput = z.output<typeof partSchema>;

const text = (formData: FormData, name: string) => String(formData.get(name) ?? "");

export function partFormValues(formData: FormData) {
  return {
    partId: text(formData, "partId"),
    code: text(formData, "code"),
    name: text(formData, "name"),
    unit: text(formData, "unit"),
    salePrice: text(formData, "salePrice"),
    currency: text(formData, "currency"),
    unitCost: formData.has("unitCost") ? text(formData, "unitCost") : "",
  };
}

// Repuestos usados en una orden (paso 52): el técnico asignado los registra desde el wizard.
export const ORDER_PART_MESSAGES = {
  part: "Elija un repuesto del catálogo.",
  quantity: "Escriba una cantidad mayor que 0, con hasta 2 decimales.",
} as const;

/** "1,5" o "1.5" → 1.5; texto no numérico → NaN (lo rechaza z.number). */
const toQuantity = (value: unknown) =>
  typeof value === "string" ? Number(value.trim().replace(",", ".")) : value;

export const listOrderPartsSchema = z.object({ orderId: z.uuid() });

export const addOrderPartSchema = z.object({
  orderId: z.uuid(),
  partId: z.uuid(ORDER_PART_MESSAGES.part),
  quantity: z.preprocess(
    toQuantity,
    z
      .number(ORDER_PART_MESSAGES.quantity)
      .gt(0, ORDER_PART_MESSAGES.quantity)
      .max(99_999_999.99, ORDER_PART_MESSAGES.quantity)
      .refine((value) => Number(value.toFixed(2)) === value, ORDER_PART_MESSAGES.quantity),
  ),
});

export const removeOrderPartSchema = z.object({ orderId: z.uuid(), orderPartId: z.uuid() });

export type AddOrderPartInput = z.input<typeof addOrderPartSchema>;
export type RemoveOrderPartInput = z.input<typeof removeOrderPartSchema>;

/** Repuesto del catálogo como lo ve el técnico: sin costo ni precio. */
export type CatalogPart = { id: string; code: string; name: string; unit: string };
