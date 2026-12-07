// Espejo de private.order_transitions (migración "state_machine"). La fuente de verdad es la BD: el trigger
// private.validate_transition decide; esto solo sirve para mostrar en la interfaz qué botones ofrecer.
// tests/unit/state-machine.test.ts compara estas filas con las de la migración.

import type { Database } from "@/lib/supabase/database.types";

export type OrderStatus = Database["public"]["Enums"]["order_status"];

export type OrderTransition = { from: OrderStatus; to: OrderStatus; permission: string };

export const orderTransitions: ReadonlyArray<OrderTransition> = [
  { from: "diagnosis", to: "awaiting_approval", permission: "corrective.create" },
  { from: "awaiting_approval", to: "approved", permission: "corrective.create" },
  { from: "approved", to: "scheduled", permission: "orders.assign" },
  { from: "scheduled", to: "in_progress", permission: "orders.execute" },
  { from: "in_progress", to: "stopped", permission: "orders.execute" },
  { from: "stopped", to: "in_progress", permission: "orders.execute" },
  { from: "in_progress", to: "completed", permission: "orders.execute" },
  { from: "completed", to: "pending_acceptance", permission: "orders.execute" },
  { from: "pending_acceptance", to: "accepted", permission: "work.accept" },
  { from: "pending_acceptance", to: "rejected", permission: "work.accept" },
  { from: "rejected", to: "in_progress", permission: "orders.execute" },
  { from: "diagnosis", to: "cancelled", permission: "orders.create" },
  { from: "awaiting_approval", to: "cancelled", permission: "orders.create" },
  { from: "approved", to: "cancelled", permission: "orders.create" },
  { from: "scheduled", to: "cancelled", permission: "orders.create" },
  { from: "in_progress", to: "cancelled", permission: "orders.create" },
  { from: "stopped", to: "cancelled", permission: "orders.create" },
];

/** Estados a los que puede pasar una orden desde `from` con los permisos de quien pregunta. */
export function allowedTransitions(
  from: OrderStatus,
  can: (permission: string) => boolean,
): OrderStatus[] {
  return orderTransitions.filter((t) => t.from === from && can(t.permission)).map((t) => t.to);
}

export const statusLabel: Record<OrderStatus, { es: string; en: string }> = {
  diagnosis: { es: "Diagnóstico", en: "Diagnosis" },
  awaiting_approval: { es: "Esperando aprobación", en: "Awaiting approval" },
  approved: { es: "Aprobada", en: "Approved" },
  scheduled: { es: "Programada", en: "Scheduled" },
  in_progress: { es: "En progreso", en: "In progress" },
  stopped: { es: "Detenida", en: "Stopped" },
  completed: { es: "Finalizada", en: "Completed" },
  pending_acceptance: { es: "Pendiente de recepción", en: "Pending acceptance" },
  accepted: { es: "Recibida", en: "Accepted" },
  rejected: { es: "Rechazada", en: "Rejected" },
  cancelled: { es: "Cancelada", en: "Cancelled" },
};
