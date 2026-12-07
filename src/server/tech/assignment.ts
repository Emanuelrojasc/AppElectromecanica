import { requireInternal } from "@/lib/auth/guards";
import type { SessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Módulo de servidor sin "use server": sus funciones no se exponen como acciones.

export type Assigned = { ctx: SessionContext; orgId: string; isLead: boolean };

/** Exige orders.execute y una asignación activa del usuario en la orden (consulta con la sesión). */
export async function requireAssignment(orderId: string): Promise<Assigned | null> {
  const ctx = await requireInternal();
  if (!ctx.org || !ctx.can("orders.execute")) return null;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("work_order_assignments")
    .select("organization_id, is_lead")
    .eq("work_order_id", orderId)
    .eq("user_id", ctx.profile.id)
    .eq("is_active", true)
    .maybeSingle();
  return data ? { ctx, orgId: data.organization_id, isLead: data.is_lead } : null;
}
