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

const optionalText = (max: number) =>
  z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    z.string().trim().max(max).optional(),
  );

export const photoMoments = ["before", "during", "after"] as const;

export const registerPhotoSchema = z.object({
  orderId: z.uuid(),
  path: z.string().trim().min(1).max(500),
  moment: z.enum(photoMoments),
  description: optionalText(500),
  stepId: z.uuid().nullish(),
  latitude: z.number().min(-90).max(90).nullish(),
  longitude: z.number().min(-180).max(180).nullish(),
  accuracyM: z.number().min(0).max(999999).nullish(),
  gpsStatus: z.enum(["ok", "denied", "unavailable", "inaccurate"]),
  takenAt: z.iso.datetime({ offset: true }).optional(),
});

export type RegisterPhotoInput = z.input<typeof registerPhotoSchema>;

/** Foto de la orden como la devuelve photoUrls (URL firmada por 5 minutos). */
export type OrderPhoto = {
  id: string;
  url: string | null;
  moment: (typeof photoMoments)[number];
  description: string | null;
  stepId: string | null;
  gpsStatus: z.infer<typeof registerPhotoSchema>["gpsStatus"];
  takenAt: string;
};

export const ACTIVITY_MESSAGES = { description: "Describa la actividad." } as const;

export const addActivitySchema = z.object({
  orderId: z.uuid(),
  description: z
    .string(ACTIVITY_MESSAGES.description)
    .trim()
    .min(1, ACTIVITY_MESSAGES.description)
    .max(500),
});

export const removeActivitySchema = z.object({ orderId: z.uuid(), activityId: z.uuid() });

export const generalNotesSchema = z.object({
  orderId: z.uuid(),
  notes: z.string().trim().max(4000),
});

export type AddActivityInput = z.input<typeof addActivitySchema>;
export type RemoveActivityInput = z.input<typeof removeActivitySchema>;
export type GeneralNotesInput = z.input<typeof generalNotesSchema>;

/** Pendientes que impiden finalizar, según las mismas reglas que valida el trigger de transición. */
export type CloseReadiness = { missingResults: number; missingPhotos: number };
