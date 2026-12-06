import { z } from "zod";

/** Los 7 valores del enum cr_province, en el orden en que se ofrecen en el formulario. */
export const PROVINCES = [
  "san_jose",
  "alajuela",
  "cartago",
  "heredia",
  "guanacaste",
  "puntarenas",
  "limon",
] as const;
export type Province = (typeof PROVINCES)[number];

export const PROVINCE_LABELS: Record<Province, string> = {
  san_jose: "San José",
  alajuela: "Alajuela",
  cartago: "Cartago",
  heredia: "Heredia",
  guanacaste: "Guanacaste",
  puntarenas: "Puntarenas",
  limon: "Limón",
};

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

/** "" o null → undefined; texto numérico → número. Acepta también un número (esquema idempotente). */
const optionalNumber = (value: unknown) => {
  if (value === null || value === undefined) return undefined;
  if (typeof value === "string") {
    const trimmed = value.trim().replace(",", ".");
    return trimmed === "" ? undefined : Number(trimmed);
  }
  return value;
};

const optionalText = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

export const SITE_MESSAGES = {
  name: "Escriba el nombre de la sede.",
  province: "Elija la provincia.",
  canton: "Escriba el cantón.",
  district: "Escriba el distrito.",
  latitude: "Latitud: entre -90 y 90.",
  longitude: "Longitud: entre -180 y 180.",
  pair: "Indique latitud y longitud, o ninguna.",
} as const;

export const siteSchema = z
  .object({
    name: z.string().trim().min(1, SITE_MESSAGES.name).max(160),
    province: z.enum(PROVINCES, SITE_MESSAGES.province),
    canton: z.string().trim().min(1, SITE_MESSAGES.canton).max(80),
    district: z.string().trim().min(1, SITE_MESSAGES.district).max(80),
    address: optionalText(300),
    latitude: z.preprocess(
      optionalNumber,
      z
        .number(SITE_MESSAGES.latitude)
        .min(-90, SITE_MESSAGES.latitude)
        .max(90, SITE_MESSAGES.latitude)
        .optional(),
    ),
    longitude: z.preprocess(
      optionalNumber,
      z
        .number(SITE_MESSAGES.longitude)
        .min(-180, SITE_MESSAGES.longitude)
        .max(180, SITE_MESSAGES.longitude)
        .optional(),
    ),
  })
  .superRefine((value, ctx) => {
    const hasLat = value.latitude !== undefined;
    const hasLng = value.longitude !== undefined;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: "custom",
        path: [hasLat ? "longitude" : "latitude"],
        message: SITE_MESSAGES.pair,
      });
    }
  });

export type SiteFormValues = z.input<typeof siteSchema>;
export type SiteInput = z.output<typeof siteSchema>;

export const CONTACT_MESSAGES = {
  name: "Escriba el nombre del contacto.",
  email: "Escriba un correo válido.",
  phone: "Teléfono: 8 dígitos.",
  reportsEmail: "Indique un correo para enviar informes.",
} as const;

export const contactSchema = z
  .object({
    name: z.string().trim().min(1, CONTACT_MESSAGES.name).max(160),
    position: optionalText(120),
    email: z.preprocess(emptyToUndefined, z.email(CONTACT_MESSAGES.email).optional()),
    phone: z.preprocess(
      (value) => emptyToUndefined(typeof value === "string" ? value.replace(/[\s-]/g, "") : value),
      z
        .string()
        .regex(/^\d{8}$/, CONTACT_MESSAGES.phone)
        .optional(),
    ),
    isPrimary: z.boolean().default(false),
    receivesReports: z.boolean().default(false),
    locale: z.enum(["es", "en"]).default("es"),
  })
  .superRefine((value, ctx) => {
    if (value.receivesReports && !value.email) {
      ctx.addIssue({ code: "custom", path: ["email"], message: CONTACT_MESSAGES.reportsEmail });
    }
  });

export type ContactFormValues = z.input<typeof contactSchema>;
export type ContactInput = z.output<typeof contactSchema>;
