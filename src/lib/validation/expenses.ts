import { z } from "zod";

// Viáticos (pasos 59 y 60): registro del técnico, corrección de un rechazado y revisión del líder.
export const EXPENSE_MESSAGES = {
  workOrder: "Elija la orden.",
  category: "Elija la categoría.",
  spentOn: "Escriba una fecha válida que no sea futura.",
  amount: "Escriba un monto mayor que 0, con hasta 2 decimales.",
  currency: "Elija la moneda.",
  vendor: "El comercio admite hasta 200 caracteres.",
  notes: "Las notas admiten hasta 2000 caracteres.",
  decision: "Elija aprobar o rechazar.",
  reason: "Indique el motivo del rechazo.",
} as const;

export const EXPENSE_CURRENCIES = ["CRC", "USD"] as const;
export const EXPENSE_STATUSES = [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "corrected",
] as const;
export const REVIEW_DECISIONS = ["approved", "rejected"] as const;

export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Fecha de negocio (YYYY-MM-DD) en America/Costa_Rica. */
export function costaRicaToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(now);
}

/** YYYY-MM-DD que existe en el calendario (rechaza 2026-02-30). */
function isCalendarDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

/** "1 250,50" o "1250.50" → 1250.5; "" → undefined; texto no numérico → NaN (lo rechaza z.number). */
const toMoney = (value: unknown) => {
  const empty = emptyToUndefined(value);
  if (typeof empty !== "string") return empty;
  return Number(empty.trim().replace(/\s/g, "").replace(",", "."));
};

const optionalText = (max: number, message: string) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max, message).optional());

const expenseFields = {
  categoryId: z.uuid(EXPENSE_MESSAGES.category),
  spentOn: z
    .string(EXPENSE_MESSAGES.spentOn)
    .refine(isCalendarDate, EXPENSE_MESSAGES.spentOn)
    // Comparación de cadenas YYYY-MM-DD: equivale a comparar fechas.
    .refine((value) => value <= costaRicaToday(), EXPENSE_MESSAGES.spentOn),
  vendor: optionalText(200, EXPENSE_MESSAGES.vendor),
  amount: z.preprocess(
    toMoney,
    z
      .number(EXPENSE_MESSAGES.amount)
      .gt(0, EXPENSE_MESSAGES.amount)
      .max(999_999_999_999.99, EXPENSE_MESSAGES.amount)
      .refine((value) => Number(value.toFixed(2)) === value, EXPENSE_MESSAGES.amount),
  ),
  currency: z.enum(EXPENSE_CURRENCIES, EXPENSE_MESSAGES.currency),
  notes: optionalText(2000, EXPENSE_MESSAGES.notes),
  reimbursable: z.boolean(),
  billable: z.boolean(),
};

/** Alta de un gasto. `clientRequestId` se genera una vez por formulario: reenviar no duplica. */
export const expenseSchema = z.object({
  workOrderId: z.uuid(EXPENSE_MESSAGES.workOrder),
  ...expenseFields,
  clientRequestId: z.uuid(),
});

/** Corrección de un gasto rechazado por su autor: la orden y el identificador de envío no cambian. */
export const updateRejectedExpenseSchema = z.object({
  expenseId: z.uuid(),
  ...expenseFields,
});

/** Revisión del líder o del admin: el motivo es obligatorio al rechazar. */
export const reviewSchema = z
  .object({
    expenseId: z.uuid(),
    decision: z.enum(REVIEW_DECISIONS, EXPENSE_MESSAGES.decision),
    reason: optionalText(1000, EXPENSE_MESSAGES.reason),
  })
  .superRefine((value, ctx) => {
    if (value.decision === "rejected" && !value.reason) {
      ctx.addIssue({ code: "custom", path: ["reason"], message: EXPENSE_MESSAGES.reason });
    }
  });

export const expenseIdSchema = z.object({ expenseId: z.uuid() });

export const attachReceiptSchema = z.object({
  expenseId: z.uuid(),
  path: z.string().min(1).max(500),
});

export type ExpenseFormValues = z.input<typeof expenseSchema>;

/** Valores iniciales del formulario: hoy en Costa Rica y un `clientRequestId` nuevo (uno por formulario). */
export function emptyExpenseValues(): ExpenseFormValues {
  return {
    workOrderId: "",
    categoryId: "",
    spentOn: costaRicaToday(),
    vendor: "",
    amount: "",
    currency: "CRC",
    notes: "",
    reimbursable: true,
    billable: false,
    clientRequestId: crypto.randomUUID(),
  };
}
export type ExpenseInput = z.output<typeof expenseSchema>;
export type UpdateRejectedExpenseInput = z.output<typeof updateRejectedExpenseSchema>;
export type ReviewInput = z.output<typeof reviewSchema>;
export type AttachReceiptInput = z.output<typeof attachReceiptSchema>;
