import { z } from "zod";

export const EQUIPMENT_STATUSES = ["operational", "faulty", "out_of_service"] as const;
export type EquipmentStatus = (typeof EQUIPMENT_STATUSES)[number];

export const EQUIPMENT_MESSAGES = {
  location: "Elija el cliente y la sede.",
  type: "Elija el tipo de equipo.",
  internalCode: "Escriba el código interno.",
  date: "Fecha inválida o futura.",
  frequency: "Frecuencia: número entero de días mayor que 0.",
  status: "Elija el estado.",
} as const;

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

/** Hoy en America/Costa_Rica, AAAA-MM-DD (las fechas de negocio se comparan en esa zona). */
export function crToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(now);
}

const pastDate = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, EQUIPMENT_MESSAGES.date)
    .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), EQUIPMENT_MESSAGES.date)
    .refine((value) => value <= crToday(), EQUIPMENT_MESSAGES.date)
    .optional(),
);

const optionalText = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

export const equipmentSchema = z.object({
  clientId: z.uuid(EQUIPMENT_MESSAGES.location),
  siteId: z.uuid(EQUIPMENT_MESSAGES.location),
  equipmentTypeId: z.uuid(EQUIPMENT_MESSAGES.type),
  internalCode: z.string().trim().min(1, EQUIPMENT_MESSAGES.internalCode).max(60),
  locationDetail: optionalText(200),
  brand: optionalText(80),
  model: optionalText(80),
  serialNumber: optionalText(80),
  installedOn: pastDate,
  lastMaintenanceOn: pastDate,
  preventiveFrequencyDays: z.preprocess((value) => {
    const empty = emptyToUndefined(value);
    return typeof empty === "string" ? Number(empty) : empty;
  }, z
    .number(EQUIPMENT_MESSAGES.frequency)
    .int(EQUIPMENT_MESSAGES.frequency)
    .positive(EQUIPMENT_MESSAGES.frequency)
    .optional()),
  status: z.enum(EQUIPMENT_STATUSES, EQUIPMENT_MESSAGES.status).default("operational"),
});

export type EquipmentInput = z.infer<typeof equipmentSchema>;

/** Valores de placa: id del punto de control → valor en texto ("" = borrar). */
export const attributesSchema = z.record(z.uuid(), z.string().trim().max(200));
export type AttributesInput = z.infer<typeof attributesSchema>;

/** Todos los mensajes que puede producir equipmentSchema (la UI solo muestra estos desde la URL). */
export const EQUIPMENT_FIELD_MESSAGES: ReadonlySet<string> = new Set(
  Object.values(EQUIPMENT_MESSAGES),
);

/**
 * Lee el formulario de equipo. La sede llega como "clientId|siteId" (un solo select agrupado por
 * cliente), así el cliente y la sede siempre son coherentes.
 */
export function equipmentFormValues(formData: FormData): Record<string, unknown> {
  const text = (name: string) => String(formData.get(name) ?? "");
  const [clientId = "", siteId = ""] = text("location").split("|");
  return {
    clientId,
    siteId,
    equipmentTypeId: text("equipmentTypeId"),
    internalCode: text("internalCode"),
    locationDetail: text("locationDetail"),
    brand: text("brand"),
    model: text("model"),
    serialNumber: text("serialNumber"),
    installedOn: text("installedOn"),
    lastMaintenanceOn: text("lastMaintenanceOn"),
    preventiveFrequencyDays: text("preventiveFrequencyDays"),
    status: text("status") || "operational",
  };
}

/** Lee los campos "cp.<controlPointId>" del formulario de datos de placa. */
export function attributesFormValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith("cp.") && typeof value === "string") values[key.slice(3)] = value;
  }
  return values;
}
