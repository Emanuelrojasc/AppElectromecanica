import { z } from "zod";

const optionalText = z
  .string()
  .trim()
  .transform((value) => (value === "" ? undefined : value))
  .optional();

/** Alta de una organización por el superadmin, con el correo de su primer administrador. */
export const createOrganizationSchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  legalName: optionalText,
  taxId: optionalText,
  adminEmail: z.email().transform((value) => value.toLowerCase()),
});

/** Configuración completa (requiere org.settings). */
export const organizationSettingsSchema = z
  .object({
    taxRate: z.coerce.number().min(0).max(100),
    gpsPolicy: z.enum(["required", "optional"]),
    preventiveLookaheadDays: z.coerce.number().int().min(0).max(365),
    lifespanWarnPct: z.coerce.number().int().min(1).max(99),
    lifespanCriticalPct: z.coerce.number().int().min(2).max(100),
    complaintTargetHours: z.coerce.number().int().positive(),
    notifyManagementOnFaultReport: z.boolean(),
    allowExampleProcedures: z.boolean(),
  })
  .refine((value) => value.lifespanWarnPct < value.lifespanCriticalPct, {
    path: ["lifespanCriticalPct"],
  });

/** Solo los días de anticipación (requiere preventive.settings). */
export const preventiveSettingsSchema = z.object({
  preventiveLookaheadDays: z.coerce.number().int().min(0).max(365),
});

/** Remitente de correo de una organización (solo superadmin). */
export const emailSenderSchema = z.object({
  organizationId: z.uuid(),
  emailFromName: optionalText,
  emailFromAddress: z
    .union([z.literal(""), z.email()])
    .transform((value) => (value === "" ? undefined : value))
    .optional(),
  emailReplyTo: z
    .union([z.literal(""), z.email()])
    .transform((value) => (value === "" ? undefined : value))
    .optional(),
});

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type OrganizationSettingsInput = z.infer<typeof organizationSettingsSchema>;
