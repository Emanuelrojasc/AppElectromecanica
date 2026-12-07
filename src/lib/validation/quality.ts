import { z } from "zod";

// Calificaciones y reclamos (paso 63): el cliente califica y reclama desde el portal; complaints.manage gestiona.
export const QUALITY_MESSAGES = {
  score: "Elija una calificación de 1 a 5.",
  comment: "El comentario admite hasta 1000 caracteres.",
  category: "Elija la categoría del reclamo.",
  description: "Describa el problema con al menos 10 caracteres.",
  assignee: "Elija a quién asignar el reclamo.",
  status: "Elija el estado.",
  note: "La nota admite hasta 1000 caracteres.",
} as const;

export const COMPLAINT_CATEGORIES = [
  "quality",
  "timeliness",
  "conduct",
  "billing",
  "safety",
  "other",
] as const;
export const COMPLAINT_STATUSES = ["open", "in_review", "resolved", "closed"] as const;

export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalText = (max: number, message: string) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max, message).optional());

/** "4" → 4; "" o texto → NaN (lo rechaza z.number). */
const toInt = (value: unknown) => (typeof value === "string" ? Number(value) : value);

export const rateSchema = z.object({
  orderId: z.uuid(),
  score: z.preprocess(
    toInt,
    z
      .number(QUALITY_MESSAGES.score)
      .int(QUALITY_MESSAGES.score)
      .min(1, QUALITY_MESSAGES.score)
      .max(5, QUALITY_MESSAGES.score),
  ),
  comment: optionalText(1000, QUALITY_MESSAGES.comment),
});

export const complaintSchema = z.object({
  orderId: z.uuid(),
  category: z.enum(COMPLAINT_CATEGORIES, QUALITY_MESSAGES.category),
  description: z
    .string(QUALITY_MESSAGES.description)
    .trim()
    .min(10, QUALITY_MESSAGES.description)
    .max(4000, QUALITY_MESSAGES.description),
});

export const assignComplaintSchema = z.object({
  complaintId: z.uuid(),
  userId: z.uuid(QUALITY_MESSAGES.assignee),
});

export const complaintStatusSchema = z.object({
  complaintId: z.uuid(),
  status: z.enum(COMPLAINT_STATUSES, QUALITY_MESSAGES.status),
  note: optionalText(1000, QUALITY_MESSAGES.note),
});
