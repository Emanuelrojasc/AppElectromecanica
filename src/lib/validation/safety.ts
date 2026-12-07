import { z } from "zod";

export const MAINTENANCE_KINDS = ["any", "preventive", "corrective"] as const;
export const SAFETY_STEP_KINDS = [
  "risk_assessment",
  "loto",
  "verification",
  "permit",
  "ppe",
  "other",
] as const;
export const SAFETY_RESPONSE_TYPES = ["confirm", "yes_no", "text", "photo"] as const;
export const RISK_KINDS = [
  "height",
  "electrical_energy",
  "unexpected_start",
  "residual_energy",
  "fluids",
  "confined_space",
  "other",
] as const;

export type SafetyStepKind = (typeof SAFETY_STEP_KINDS)[number];
export type SafetyResponseType = (typeof SAFETY_RESPONSE_TYPES)[number];
export type RiskKind = (typeof RISK_KINDS)[number];

export const SAFETY_MESSAGES = {
  name: "Escriba el nombre del procedimiento.",
  equipmentType: "Elija un tipo de equipo válido.",
  maintenanceKind: "Elija el tipo de mantenimiento.",
  kind: "Elija el tipo de cada paso.",
  instruction: "Escriba la instrucción de cada paso.",
  responseType: "Elija el tipo de respuesta de cada paso.",
  steps: "Agregue al menos un paso.",
} as const;

export const SAFETY_FIELD_MESSAGES: ReadonlySet<string> = new Set(Object.values(SAFETY_MESSAGES));

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

/** Procedimiento nuevo. Sin tipo de equipo = aplica a todos los tipos. */
export const safetyProcedureSchema = z.object({
  name: z.string().trim().min(1, SAFETY_MESSAGES.name).max(160),
  equipmentTypeId: z.preprocess(emptyToUndefined, z.uuid(SAFETY_MESSAGES.equipmentType).optional()),
  maintenanceKind: z.enum(MAINTENANCE_KINDS, SAFETY_MESSAGES.maintenanceKind),
});
export type SafetyProcedureInput = z.infer<typeof safetyProcedureSchema>;

export const safetyStepSchema = z.object({
  kind: z.enum(SAFETY_STEP_KINDS, SAFETY_MESSAGES.kind),
  instruction: z.string().trim().min(1, SAFETY_MESSAGES.instruction).max(500),
  requiresEvidence: z.boolean().default(false),
  isCritical: z.boolean().default(false),
  responseType: z.enum(SAFETY_RESPONSE_TYPES, SAFETY_MESSAGES.responseType).default("confirm"),
});
export type SafetyStepInput = z.infer<typeof safetyStepSchema>;

/** Pasos en su orden final: la posición de cada uno es su índice + 1. */
export const safetyStepsSchema = z.array(safetyStepSchema).min(1, SAFETY_MESSAGES.steps).max(100);
