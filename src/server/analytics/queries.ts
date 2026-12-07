// Consultas del dashboard (paso 65). Funciones de servidor, no acciones: las llaman Server Components. Leen las vistas
// analytics_* y las tablas operativas con el cliente de sesión, así que la RLS de quien mira decide qué filas cuentan
// (sin analytics.export las vistas devuelven 0 filas). Las vistas no exponen organization_id: se filtran por el
// nombre de la organización activa para que un usuario con varias membresías vea solo la que tiene abierta.
import { getSessionContext } from "@/lib/auth/session";
import type { OrderStatus } from "@/lib/orders/state-machine";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { crToday } from "@/lib/validation/equipment";
import { ORDER_STATUSES } from "@/lib/validation/orders";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

export type StatusCount = { status: OrderStatus; count: number };
export type RatingSummary = { average: number | null; count: number };
export type OpenFaultReport = {
  id: string;
  description: string;
  urgency: string;
  createdAt: string;
  equipmentId: string | null;
  equipmentCode: string | null;
  siteName: string | null;
  clientName: string | null;
};
export type PendingOrder = {
  id: string;
  number: string;
  status: OrderStatus;
  scheduledAt: string | null;
  siteName: string | null;
  clientName: string | null;
};

async function activeOrg() {
  const ctx = await getSessionContext();
  return ctx?.org ? { ctx, org: ctx.org } : null;
}

function unauthenticated<T>(): Result<T> {
  return fail("UNAUTHENTICATED", "Inicie sesión para continuar.");
}

/** Fechas YYYY-MM-DD opcionales; una fecha mal formada se rechaza antes de consultar. */
function validRange(from?: string, to?: string): boolean {
  return (!from || DATE.test(from)) && (!to || DATE.test(to));
}

/** Día siguiente a `to` (límite exclusivo, para incluir todo el último día). */
function nextDay(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);
}

/** Órdenes por estado de analytics_ordenes; con rango, solo las programadas entre `from` y `to` (inclusive). */
export async function ordersByStatus(from?: string, to?: string): Promise<Result<StatusCount[]>> {
  if (!validRange(from, to)) return fail("VALIDATION_FAILED", "Revise el rango de fechas.");
  const session = await activeOrg();
  if (!session) return unauthenticated();
  const supabase = await createSupabaseServerClient();

  const counts = await Promise.all(
    ORDER_STATUSES.map(async (status) => {
      let query = supabase
        .from("analytics_ordenes")
        .select("numero", { count: "exact", head: true })
        .eq("organizacion", session.org.name)
        .eq("estado", status);
      if (from) query = query.gte("programada", from);
      if (to) query = query.lt("programada", nextDay(to));
      const { count, error } = await query;
      return { status, count: count ?? 0, error };
    }),
  );
  const failed = counts.find((row) => row.error);
  if (failed?.error) return toResultError(failed.error);
  return ok(counts.map(({ status, count }) => ({ status, count })));
}

/** Mediciones fuera de rango registradas en los últimos 30 días. */
export async function outOfRangeLast30Days(): Promise<Result<number>> {
  const session = await activeOrg();
  if (!session) return unauthenticated();
  const supabase = await createSupabaseServerClient();
  const since = new Date(Date.now() - 30 * DAY_MS).toISOString();
  const { count, error } = await supabase
    .from("analytics_mediciones")
    .select("numero_orden", { count: "exact", head: true })
    .eq("organizacion", session.org.name)
    .eq("fuera_de_rango", true)
    .gte("registrado", since);
  if (error) return toResultError(error);
  return ok(count ?? 0);
}

/** Sugerencias de preventivo abiertas cuya fecha ya pasó (hoy en America/Costa_Rica). */
export async function overduePreventives(): Promise<Result<number>> {
  const session = await activeOrg();
  if (!session) return unauthenticated();
  const supabase = await createSupabaseServerClient();
  const { count, error } = await supabase
    .from("preventive_suggestions")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", session.org.id)
    .eq("status", "open")
    .eq("is_active", true)
    .lt("due_on", crToday());
  if (error) return toResultError(error);
  return ok(count ?? 0);
}

/** Promedio de calificaciones (1–5) de analytics_calificaciones; con rango, por fecha de la calificación. */
export async function averageRating(from?: string, to?: string): Promise<Result<RatingSummary>> {
  if (!validRange(from, to)) return fail("VALIDATION_FAILED", "Revise el rango de fechas.");
  const session = await activeOrg();
  if (!session) return unauthenticated();
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("analytics_calificaciones")
    .select("puntaje")
    .eq("organizacion", session.org.name);
  if (from) query = query.gte("fecha", from);
  if (to) query = query.lt("fecha", nextDay(to));
  const { data, error } = await query;
  if (error) return toResultError(error);
  const scores = (data ?? []).map((row) => row.puntaje);
  const average =
    scores.length === 0
      ? null
      : Math.round((scores.reduce((sum, score) => sum + score, 0) / scores.length) * 10) / 10;
  return ok({ average, count: scores.length });
}

/** Cotizaciones enviadas que esperan respuesta del cliente. */
export async function pendingQuotes(): Promise<Result<number>> {
  const session = await activeOrg();
  if (!session) return unauthenticated();
  const supabase = await createSupabaseServerClient();
  const { count, error } = await supabase
    .from("quotes")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", session.org.id)
    .eq("status", "sent")
    .eq("is_active", true);
  if (error) return toResultError(error);
  return ok(count ?? 0);
}

/** Reportes de falla abiertos, los más recientes primero. Exige fault_reports.manage. */
export async function openFaultReports(): Promise<Result<OpenFaultReport[]>> {
  const session = await activeOrg();
  if (!session) return unauthenticated();
  if (!session.ctx.can("fault_reports.manage")) return fail("FORBIDDEN", "No tiene permiso.");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("fault_reports")
    .select(
      "id, description, urgency, created_at, equipment_id, equipment(internal_code), client_sites(name, clients(trade_name))",
    )
    .eq("organization_id", session.org.id)
    .eq("status", "open")
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) return toResultError(error);
  return ok(
    (data ?? []).map((row) => ({
      id: row.id,
      description: row.description,
      urgency: row.urgency,
      createdAt: row.created_at,
      equipmentId: row.equipment_id,
      equipmentCode: row.equipment?.internal_code ?? null,
      siteName: row.client_sites?.name ?? null,
      clientName: row.client_sites?.clients?.trade_name ?? null,
    })),
  );
}

const PENDING_STATUSES = ["scheduled", "in_progress", "stopped", "rejected"] as const;

/** Órdenes abiertas asignadas a quien mira ("Mis pendientes"), las más próximas primero. */
export async function myPendingOrders(): Promise<Result<PendingOrder[]>> {
  const session = await activeOrg();
  if (!session) return unauthenticated();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_order_assignments")
    .select(
      "work_orders!inner(id, number, status, scheduled_at, client_sites(name, clients(trade_name)))",
    )
    .eq("user_id", session.ctx.profile.id)
    .eq("organization_id", session.org.id)
    .eq("is_active", true)
    .in("work_orders.status", [...PENDING_STATUSES])
    .limit(50);
  if (error) return toResultError(error);
  return ok(
    (data ?? [])
      .map(({ work_orders: order }) => ({
        id: order.id,
        number: order.number,
        status: order.status,
        scheduledAt: order.scheduled_at,
        siteName: order.client_sites?.name ?? null,
        clientName: order.client_sites?.clients?.trade_name ?? null,
      }))
      .sort((a, b) => (a.scheduledAt ?? "9999").localeCompare(b.scheduledAt ?? "9999")),
  );
}
