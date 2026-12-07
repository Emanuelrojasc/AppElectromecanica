import { z } from "zod";

export const FAULT_URGENCIES = ["low", "medium", "high", "urgent"] as const;
export type FaultUrgency = (typeof FAULT_URGENCIES)[number];

export const FAULT_MAX_PHOTOS = 3;
export const FAULT_MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export const FAULT_MESSAGES = {
  site: "Elija la sede.",
  equipment: "Elija un equipo de la sede seleccionada.",
  description: "Describa la falla con al menos 10 caracteres.",
  descriptionMax: "La descripción admite hasta 2000 caracteres.",
  urgency: "Elija la urgencia.",
  photosMax: "Adjunte como máximo 3 fotos.",
  photoType: "Las fotos deben ser imágenes.",
  photoSize: "Cada foto debe pesar como máximo 5 MB.",
} as const;

export const FAULT_FIELD_MESSAGES: ReadonlySet<string> = new Set(Object.values(FAULT_MESSAGES));

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

export const faultReportSchema = z.object({
  siteId: z.uuid(FAULT_MESSAGES.site),
  equipmentId: z.preprocess(emptyToUndefined, z.uuid(FAULT_MESSAGES.equipment).optional()),
  description: z
    .string(FAULT_MESSAGES.description)
    .trim()
    .min(10, FAULT_MESSAGES.description)
    .max(2000, FAULT_MESSAGES.descriptionMax),
  urgency: z.enum(FAULT_URGENCIES, FAULT_MESSAGES.urgency),
  photos: z
    .array(
      z
        .instanceof(File)
        .refine((file) => file.type.startsWith("image/"), FAULT_MESSAGES.photoType)
        .refine((file) => file.size <= FAULT_MAX_PHOTO_BYTES, FAULT_MESSAGES.photoSize),
    )
    .max(FAULT_MAX_PHOTOS, FAULT_MESSAGES.photosMax),
});

export type FaultReportInput = z.input<typeof faultReportSchema>;

/** Valores del formulario; descarta los campos de archivo vacíos que envía el navegador. */
export function faultReportFormValues(formData: FormData): FaultReportInput {
  return {
    siteId: String(formData.get("siteId") ?? ""),
    equipmentId: String(formData.get("equipmentId") ?? ""),
    description: String(formData.get("description") ?? ""),
    urgency: String(formData.get("urgency") ?? "") as FaultUrgency,
    photos: formData
      .getAll("photos")
      .filter((value): value is File => value instanceof File && value.size > 0),
  };
}
