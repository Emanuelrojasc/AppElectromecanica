import { z } from "zod";

// Entradas de las acciones del técnico en campo (paso 43 en adelante).
export const TECH_MESSAGES = {
  response: "Responda este paso.",
  reason: "Indique el motivo.",
} as const;

export const safetyResultSchema = z.object({
  orderId: z.uuid(),
  safetyStepId: z.uuid(),
  response: z.string(TECH_MESSAGES.response).trim().min(1, TECH_MESSAGES.response).max(2000),
  evidencePath: z.string().trim().min(1).max(500).optional(),
});

export const evidenceUploadSchema = z.object({ orderId: z.uuid(), safetyStepId: z.uuid() });

export const orderIdSchema = z.object({ orderId: z.uuid() });

export const stopWorkSchema = z.object({
  orderId: z.uuid(),
  reason: z.string(TECH_MESSAGES.reason).trim().min(1, TECH_MESSAGES.reason).max(1000),
  unsafeCondition: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    z.string().trim().max(1000).optional(),
  ),
});

export type SafetyResultInput = z.input<typeof safetyResultSchema>;
export type EvidenceUploadInput = z.input<typeof evidenceUploadSchema>;
export type StopWorkInput = z.input<typeof stopWorkSchema>;

export const resultSchema = z.object({
  orderId: z.uuid(),
  stepId: z.uuid(),
  value: z.union([z.string().max(2000), z.boolean()]),
  comment: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    z.string().trim().max(1000).optional(),
  ),
});

export type ResultInput = z.input<typeof resultSchema>;
