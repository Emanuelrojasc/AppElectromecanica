import { z } from "zod";

export const ORDER_KINDS = ["preventive", "corrective"] as const;
export const ORDER_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export const ORDER_STATUSES = [
  "diagnosis",
  "awaiting_approval",
  "approved",
  "scheduled",
  "in_progress",
  "stopped",
  "completed",
  "pending_acceptance",
  "accepted",
  "rejected",
  "cancelled",
] as const;

export type OrderKind = (typeof ORDER_KINDS)[number];
export type OrderPriority = (typeof ORDER_PRIORITIES)[number];

export const ORDER_MESSAGES = {
  kind: "Elija el tipo de orden.",
  client: "Elija el cliente.",
  site: "Elija la sede.",
  priority: "Elija la prioridad.",
  reason: "Describa el motivo de la orden correctiva (al menos 5 caracteres).",
  scheduledAt: "Indique la fecha y hora programadas.",
  equipment: "Seleccione al menos un equipo.",
  equipmentMax: "Seleccione como máximo 20 equipos.",
  equipmentDuplicate: "Un equipo aparece dos veces.",
  oneLead: "Elija como máximo un líder.",
  cancelReason: "Indique el motivo de la cancelación.",
} as const;

export const ORDER_FIELD_MESSAGES: ReadonlySet<string> = new Set(Object.values(ORDER_MESSAGES));

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

/**
 * Fecha y hora programadas. Acepta ISO con zona o el valor de `<input type="datetime-local">`
 * ("2026-12-08T09:00"), que se interpreta en America/Costa_Rica (UTC−6, sin horario de verano).
 */
const scheduledAtSchema = z.preprocess((value) => {
  const empty = emptyToUndefined(value);
  if (typeof empty !== "string") return empty;
  const local = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.exec(empty.trim());
  if (!local) return empty.trim();
  return `${empty.trim()}${local[1] ? "" : ":00"}-06:00`;
}, z.iso.datetime({ offset: true, message: ORDER_MESSAGES.scheduledAt }).optional());

export const assignmentSchema = z.object({
  userId: z.uuid(),
  isLead: z.boolean().default(false),
});

export const createWorkOrderSchema = z
  .object({
    kind: z.enum(ORDER_KINDS, ORDER_MESSAGES.kind),
    clientId: z.uuid(ORDER_MESSAGES.client),
    siteId: z.uuid(ORDER_MESSAGES.site),
    priority: z.enum(ORDER_PRIORITIES, ORDER_MESSAGES.priority).default("medium"),
    reason: z.preprocess(emptyToUndefined, z.string().trim().max(2000).optional()),
    scheduledAt: scheduledAtSchema,
    equipmentIds: z
      .array(z.uuid(ORDER_MESSAGES.equipment))
      .min(1, ORDER_MESSAGES.equipment)
      .max(20, ORDER_MESSAGES.equipmentMax)
      .refine((ids) => new Set(ids).size === ids.length, ORDER_MESSAGES.equipmentDuplicate),
    templateByEquipment: z.record(z.uuid(), z.uuid()).default({}),
    assignments: z
      .array(assignmentSchema)
      .default([])
      .refine((list) => list.filter((a) => a.isLead).length <= 1, ORDER_MESSAGES.oneLead),
    faultReportId: z.preprocess(emptyToUndefined, z.uuid().optional()),
  })
  .superRefine((value, ctx) => {
    if (value.kind === "corrective" && (value.reason?.length ?? 0) < 5) {
      ctx.addIssue({ code: "custom", path: ["reason"], message: ORDER_MESSAGES.reason });
    }
    if (value.kind === "preventive" && !value.scheduledAt) {
      ctx.addIssue({ code: "custom", path: ["scheduledAt"], message: ORDER_MESSAGES.scheduledAt });
    }
  });
export type CreateWorkOrderInput = z.input<typeof createWorkOrderSchema>;
export type CreateWorkOrderData = z.output<typeof createWorkOrderSchema>;

export const transitionSchema = z
  .object({
    orderId: z.uuid(),
    to: z.enum(ORDER_STATUSES),
    cancelReason: z.preprocess(emptyToUndefined, z.string().trim().max(1000).optional()),
  })
  .superRefine((value, ctx) => {
    if (value.to === "cancelled" && !value.cancelReason) {
      ctx.addIssue({
        code: "custom",
        path: ["cancelReason"],
        message: ORDER_MESSAGES.cancelReason,
      });
    }
  });
export type TransitionInput = z.input<typeof transitionSchema>;

/**
 * Formulario de /orders/new → entrada de createWorkOrder. Campos: kind, clientId, siteId, priority, reason,
 * scheduledAt, faultReportId, equipment (varios), template.<equipmentId>, crew (varios), lead.
 */
export function workOrderFormValues(formData: FormData): CreateWorkOrderInput {
  const text = (name: string) => String(formData.get(name) ?? "");
  const equipmentIds = formData.getAll("equipment").map(String);
  const templateByEquipment: Record<string, string> = {};
  for (const id of equipmentIds) {
    const template = text(`template.${id}`);
    if (template) templateByEquipment[id] = template;
  }
  const lead = text("lead");
  const crew = new Set(formData.getAll("crew").map(String));
  if (lead) crew.add(lead);
  return {
    kind: text("kind") as OrderKind,
    clientId: text("clientId"),
    siteId: text("siteId"),
    priority: (text("priority") || "medium") as OrderPriority,
    reason: text("reason"),
    scheduledAt: text("scheduledAt"),
    faultReportId: text("faultReportId"),
    equipmentIds,
    templateByEquipment,
    assignments: [...crew].map((userId) => ({ userId, isLead: userId === lead })),
  };
}
