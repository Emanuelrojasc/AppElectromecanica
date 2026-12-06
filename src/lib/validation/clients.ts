import { z } from "zod";

export const ID_TYPES = ["fisica", "juridica", "dimex", "nite"] as const;
export type IdType = (typeof ID_TYPES)[number];

/** Longitudes válidas de la identificación costarricense, solo dígitos. */
const ID_RULES: Record<IdType, { lengths: number[]; message: string }> = {
  fisica: { lengths: [9], message: "Cédula física: 9 dígitos." },
  juridica: { lengths: [10], message: "Cédula jurídica: 10 dígitos." },
  dimex: { lengths: [11, 12], message: "DIMEX: 11 o 12 dígitos." },
  nite: { lengths: [10], message: "NITE: 10 dígitos." },
};

/** Quita guiones y espacios (el formulario lo hace antes de validar). */
export function digitsOnly(value: string): string {
  return value.replace(/[\s-]/g, "");
}

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

export const clientSchema = z
  .object({
    tradeName: z.string().trim().min(1, "Escriba el nombre comercial.").max(160),
    legalName: z.preprocess(emptyToUndefined, z.string().trim().max(200).optional()),
    idType: z.enum(ID_TYPES, "Elija el tipo de identificación."),
    idNumber: z.string().trim(),
    billingEmail: z.preprocess(
      emptyToUndefined,
      z.email("Escriba un correo de facturación válido.").optional(),
    ),
    phone: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .regex(/^\d{8}$/, "Teléfono: 8 dígitos.")
        .optional(),
    ),
    preferredLocale: z.enum(["es", "en"]).default("es"),
  })
  .superRefine((value, ctx) => {
    const rule = ID_RULES[value.idType];
    if (!rule) return;
    if (!/^\d+$/.test(value.idNumber) || !rule.lengths.includes(value.idNumber.length)) {
      ctx.addIssue({ code: "custom", path: ["idNumber"], message: rule.message });
    }
  });

export type ClientInput = z.infer<typeof clientSchema>;

/**
 * Todos los mensajes que puede producir clientSchema. La interfaz solo muestra un mensaje recibido
 * por URL si está en esta lista (nunca texto arbitrario).
 */
export const CLIENT_FIELD_MESSAGES: ReadonlySet<string> = new Set([
  ...Object.values(ID_RULES).map((rule) => rule.message),
  "Escriba el nombre comercial.",
  "Elija el tipo de identificación.",
  "Escriba un correo de facturación válido.",
  "Teléfono: 8 dígitos.",
]);

/** Lee el formulario de cliente y normaliza identificación y teléfono. */
export function clientFormValues(formData: FormData): Record<string, unknown> {
  const text = (name: string) => String(formData.get(name) ?? "");
  return {
    tradeName: text("tradeName"),
    legalName: text("legalName"),
    idType: text("idType"),
    idNumber: digitsOnly(text("idNumber")),
    billingEmail: text("billingEmail").trim(),
    phone: digitsOnly(text("phone")),
    preferredLocale: text("preferredLocale") || "es",
  };
}
