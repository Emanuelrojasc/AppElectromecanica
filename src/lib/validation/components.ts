import { z } from "zod";

export const LIFE_SOURCES = ["manufacturer", "internal_policy", "client"] as const;
export type LifeSource = (typeof LIFE_SOURCES)[number];

export const COMPONENT_MESSAGES = {
  name: "Escriba el nombre del componente.",
  equipmentType: "Elija el tipo de equipo.",
  equipment: "Elija el equipo.",
  lifeYears: "La vida útil debe ser un número mayor que 0, hasta 999.",
  date: "Escriba una fecha válida.",
  lifeSource: "Elija el origen de la vida útil.",
} as const;

export const COMPONENT_FIELD_MESSAGES: ReadonlySet<string> = new Set(
  Object.values(COMPONENT_MESSAGES),
);

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

/** "" → undefined; "2,5" o "2.5" → 2.5; texto no numérico → NaN (lo rechaza z.number). */
const toOptionalNumber = (value: unknown) => {
  const empty = emptyToUndefined(value);
  return typeof empty === "string" ? Number(empty.trim().replace(",", ".")) : empty;
};

/** numeric(5, 2) con check > 0. */
const lifeYears = z.preprocess(
  toOptionalNumber,
  z
    .number(COMPONENT_MESSAGES.lifeYears)
    .gt(0, COMPONENT_MESSAGES.lifeYears)
    .max(999, COMPONENT_MESSAGES.lifeYears)
    .optional(),
);

const optionalText = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

const optionalDate = z.preprocess(emptyToUndefined, z.iso.date(COMPONENT_MESSAGES.date).optional());

export const componentTemplateSchema = z.object({
  name: z.string().trim().min(1, COMPONENT_MESSAGES.name).max(160),
  equipmentTypeId: z.uuid(COMPONENT_MESSAGES.equipmentType),
  defaultLifeYears: lifeYears,
});
export type ComponentTemplateInput = z.infer<typeof componentTemplateSchema>;

/** Al actualizar no cambia el tipo de equipo. */
export const componentTemplateUpdateSchema = componentTemplateSchema.omit({
  equipmentTypeId: true,
});

export const equipmentComponentSchema = z.object({
  name: z.string().trim().min(1, COMPONENT_MESSAGES.name).max(160),
  componentTemplateId: z.preprocess(emptyToUndefined, z.uuid().optional()),
  manufacturer: optionalText(120),
  model: optionalText(120),
  installedOn: optionalDate,
  expectedLifeYears: lifeYears,
  lifeSource: z.preprocess(
    emptyToUndefined,
    z.enum(LIFE_SOURCES, COMPONENT_MESSAGES.lifeSource).optional(),
  ),
});
export type EquipmentComponentInput = z.infer<typeof equipmentComponentSchema>;

const text = (formData: FormData, name: string) => String(formData.get(name) ?? "");

export function componentTemplateFormValues(formData: FormData): Record<string, unknown> {
  return {
    name: text(formData, "name"),
    equipmentTypeId: text(formData, "equipmentTypeId"),
    defaultLifeYears: text(formData, "defaultLifeYears"),
  };
}

export function equipmentComponentFormValues(formData: FormData): Record<string, unknown> {
  return {
    name: text(formData, "name"),
    componentTemplateId: text(formData, "componentTemplateId"),
    manufacturer: text(formData, "manufacturer"),
    model: text(formData, "model"),
    installedOn: text(formData, "installedOn"),
    expectedLifeYears: text(formData, "expectedLifeYears"),
    lifeSource: text(formData, "lifeSource"),
  };
}

// Reemplazo de un componente (paso 61): fecha y motivo obligatorios; evidencia opcional (ruta de Storage).
export const REPLACEMENT_MESSAGES = {
  replacedOn: "Escriba la fecha del reemplazo.",
  reason: "Escriba el motivo del reemplazo.",
} as const;

export const replaceComponentSchema = z.object({
  componentId: z.uuid(),
  replacedOn: z.iso.date(REPLACEMENT_MESSAGES.replacedOn),
  reason: z.string(REPLACEMENT_MESSAGES.reason).trim().min(1, REPLACEMENT_MESSAGES.reason).max(500),
  evidencePath: optionalText(500),
});
export type ReplaceComponentInput = z.infer<typeof replaceComponentSchema>;
