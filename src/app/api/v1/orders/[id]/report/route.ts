import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { generateAndStoreReport } from "@/lib/pdf/report-data";
import { type ErrorCode, fail, httpStatus, ok } from "@/lib/result";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SIGNED_URL_SECONDS = 300;
const paramsSchema = z.object({ id: z.uuid() });

type RouteContext = { params: Promise<{ id: string }> };

function failure(code: ErrorCode) {
  return NextResponse.json(fail(code), { status: httpStatus(code) });
}

/** El host de Origin debe ser el mismo del header Host (sin Origin también se rechaza). */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Sesión (401) e id válido; la orden debe ser visible por RLS para el usuario (si no, 404). */
async function visibleOrder(context: RouteContext) {
  const ctx = await getSessionContext();
  if (!ctx) return { response: failure("UNAUTHENTICATED") } as const;
  const parsed = paramsSchema.safeParse(await context.params);
  if (!parsed.success) return { response: failure("NOT_FOUND") } as const;
  const supabase = await createSupabaseServerClient();
  const { data: order } = await supabase
    .from("work_orders")
    .select("id, organization_id")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!order) return { response: failure("NOT_FOUND") } as const;
  return { ctx, supabase, order } as const;
}

/** GET → 302 a una URL firmada (5 minutos) de la última versión del informe; sin informe → 404. */
export async function GET(_request: Request, context: RouteContext) {
  const found = await visibleOrder(context);
  if ("response" in found) return found.response;

  // La fila de work_order_reports es visible por RLS (P1, P4 o P3): con eso basta para firmar el archivo.
  const { data: report } = await found.supabase
    .from("work_order_reports")
    .select("storage_path")
    .eq("work_order_id", found.order.id)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!report) return failure("NOT_FOUND");

  const { data: signed, error } = await createSupabaseAdminClient()
    .storage.from("reports")
    .createSignedUrl(report.storage_path, SIGNED_URL_SECONDS);
  if (error || !signed) return failure("NOT_FOUND");
  return NextResponse.redirect(signed.signedUrl, {
    status: 302,
    headers: { "Cache-Control": "no-store" },
  });
}

/** POST → genera una versión borrador. Personal interno asignado a la orden o con orders.view_all. */
export async function POST(request: Request, context: RouteContext) {
  if (!sameOrigin(request)) return failure("FORBIDDEN");
  const found = await visibleOrder(context);
  if ("response" in found) return found.response;
  const { ctx, supabase, order } = found;
  if (ctx.profile.user_type !== "internal") return failure("NOT_FOUND");

  const canViewAll = ctx.org?.id === order.organization_id && ctx.can("orders.view_all");
  if (!canViewAll) {
    const { data: assignment } = await supabase
      .from("work_order_assignments")
      .select("id")
      .eq("work_order_id", order.id)
      .eq("user_id", ctx.profile.id)
      .eq("is_active", true)
      .maybeSingle();
    if (!assignment) return failure("FORBIDDEN");
  }

  try {
    const report = await generateAndStoreReport(order.id, "draft");
    if (!report) return failure("NOT_FOUND");
    return NextResponse.json(ok({ version: report.version }), { status: 200 });
  } catch {
    return failure("INTERNAL");
  }
}
