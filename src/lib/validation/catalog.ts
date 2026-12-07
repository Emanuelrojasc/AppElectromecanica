import { z } from "zod";

export const CONTROL_DATA_TYPES = ["number", "boolean", "text", "option", "photo"] as const;
export type ControlDataType = (typeof CONTROL_DATA_TYPES)[number];

export const CATALOG_MESSAGES = {
  typeName: "Escriba el nombre del tipo.",
  typeCode: "Código: solo minúsculas y guion bajo, sin espacios.",
  pointName: "Escriba el nombre del punto de control.",
  dataType: "Elija el tipo de dato.",
  number: "Escriba un número.",
  range: "El máximo debe ser mayor que el mínimo.",
  options: "Agregue al menos una opción.",
  equipmentType: "Elija el tipo de equipo.",
  controlPoint: "Elija el punto de control.",
} as const;

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

/** "" → undefined; "1,5" o "1.5" → 1.5; texto no numérico → NaN (lo rechaza z.number). */
const toOptionalNumber = (value: unknown) => {
  const empty = emptyToUndefined(value);
  if (typeof empty !== "string") return empty;
  return Number(empty.trim().replace(",", "."));
};

/** "Normal, Bajo\nAlto" → ["Normal", "Bajo", "Alto"]; acepta también un arreglo. Sin vacíos ni repetidos. */
const toOptions = (value: unknown) => {
  const items = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/[,\n]/)
      : [];
  return [...new Set(items.map((item) => String(item).trim()).filter(Boolean))];
};

export const equipmentTypeSchema = z.object({
  name: z.string().trim().min(1, CATALOG_MESSAGES.typeName).max(120),
  code: z
    .string()
    .trim()
    .regex(/^[a-z_]+$/, CATALOG_MESSAGES.typeCode)
    .max(60, CATALOG_MESSAGES.typeCode),
});
export type EquipmentTypeInput = z.infer<typeof equipmentTypeSchema>;

/**
 * Punto de control. `minValue`/`maxValue` solo cuentan para `number` (con mínimo < máximo) y `options`
 * solo para `option` (al menos una); en los demás tipos se descartan en la salida.
 */
export const controlPointSchema = z
  .object({
    name: z.string().trim().min(1, CATALOG_MESSAGES.pointName).max(160),
    dataType: z.enum(CONTROL_DATA_TYPES, CATALOG_MESSAGES.dataType),
    unit: z.preprocess(emptyToUndefined, z.string().trim().max(20).optional()),
    minValue: z.preprocess(toOptionalNumber, z.number(CATALOG_MESSAGES.number).optional()),
    maxValue: z.preprocess(toOptionalNumber, z.number(CATALOG_MESSAGES.number).optional()),
    options: z.preprocess(toOptions, z.array(z.string().max(80))),
  })
  .superRefine((value, ctx) => {
    if (
      value.dataType === "number" &&
      value.minValue !== undefined &&
      value.maxValue !== undefined &&
      value.minValue >= value.maxValue
    ) {
      ctx.addIssue({ code: "custom", path: ["maxValue"], message: CATALOG_MESSAGES.range });
    }
    if (value.dataType === "option" && value.options.length === 0) {
      ctx.addIssue({ code: "custom", path: ["options"], message: CATALOG_MESSAGES.options });
    }
  })
  .transform((value) => ({
    ...value,
    minValue: value.dataType === "number" ? value.minValue : undefined,
    maxValue: value.dataType === "number" ? value.maxValue : undefined,
    options: value.dataType === "option" ? value.options : undefined,
  }));
export type ControlPointInput = z.infer<typeof controlPointSchema>;

export const typeControlPointSchema = z.object({
  equipmentTypeId: z.uuid(CATALOG_MESSAGES.equipmentType),
  controlPointId: z.uuid(CATALOG_MESSAGES.controlPoint),
  isNameplate: z.boolean().default(false),
});
export type TypeControlPointInput = z.infer<typeof typeControlPointSchema>;

/** Todos los mensajes que pueden producir estos esquemas (la UI solo muestra estos desde la URL). */
export const CATALOG_FIELD_MESSAGES: ReadonlySet<string> = new Set(Object.values(CATALOG_MESSAGES));

const text = (formData: FormData, name: string) => String(formData.get(name) ?? "");

export function equipmentTypeFormValues(formData: FormData): Record<string, unknown> {
  return { name: text(formData, "name"), code: text(formData, "code") };
}

export function controlPointFormValues(formData: FormData): Record<string, unknown> {
  return {
    name: text(formData, "name"),
    dataType: text(formData, "dataType"),
    unit: text(formData, "unit"),
    minValue: text(formData, "minValue"),
    maxValue: text(formData, "maxValue"),
    options: text(formData, "options"),
  };
}

export function typeControlPointFormValues(formData: FormData): Record<string, unknown> {
  return {
    equipmentTypeId: text(formData, "equipmentTypeId"),
    controlPointId: text(formData, "controlPointId"),
    isNameplate: formData.get("isNameplate") === "on",
  };
}

export const TEMPLATE_MESSAGES = {
  name: "Escriba el nombre de la plantilla.",
  equipmentType: "Elija el tipo de equipo.",
  controlPoint: "Elija el punto de control de cada paso.",
  instruction: "Escriba la instrucción de cada paso.",
  steps: "Agregue al menos un paso.",
} as const;

export const templateSchema = z.object({
  name: z.string().trim().min(1, TEMPLATE_MESSAGES.name).max(160),
  equipmentTypeId: z.uuid(TEMPLATE_MESSAGES.equipmentType),
});
export type TemplateInput = z.infer<typeof templateSchema>;

export const templateStepSchema = z.object({
  controlPointId: z.uuid(TEMPLATE_MESSAGES.controlPoint),
  instruction: z.string().trim().min(1, TEMPLATE_MESSAGES.instruction).max(500),
  isRequired: z.boolean().default(true),
  requiresPhoto: z.boolean().default(false),
});
export type TemplateStepInput = z.infer<typeof templateStepSchema>;

/** Pasos en su orden final: la posición de cada uno es su índice + 1. */
export const templateStepsSchema = z
  .array(templateStepSchema)
  .min(1, TEMPLATE_MESSAGES.steps)
  .max(100);
