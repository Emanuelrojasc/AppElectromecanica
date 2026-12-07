import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { deliverPendingNotifications } from "@/lib/email/send";
import { cronEnv } from "@/lib/env";
import { fail, httpStatus, ok, toResultError } from "@/lib/result";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type CronDailyData = {
  suggestions: number;
  expiredQuotes: number;
  emailsSent: number;
};

/** Compara la cabecera con el secreto en tiempo constante; longitudes distintas nunca coinciden. */
function isAuthorized(header: string | null): boolean {
  if (header === null) return false;
  const expected = Buffer.from(`Bearer ${cronEnv().CRON_SECRET}`);
  const received = Buffer.from(header);
  if (received.length !== expected.length) return false;
  return timingSafeEqual(received, expected);
}

/** Fecha de negocio (YYYY-MM-DD) en America/Costa_Rica. */
function costaRicaToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(new Date());
}

function errorResponse(error: Parameters<typeof toResultError>[0]) {
  const result = toResultError(error);
  const status = result.ok ? 500 : httpStatus(result.error.code);
  return NextResponse.json(result, { status });
}

// Cron diario de Vercel: sugerencias preventivas, vencimiento de cotizaciones y reintento de correos pendientes.
export async function GET(request: Request) {
  if (!isAuthorized(request.headers.get("authorization"))) {
    return NextResponse.json(fail("UNAUTHENTICATED"), { status: httpStatus("UNAUTHENTICATED") });
  }

  const admin = createSupabaseAdminClient();
  const today = costaRicaToday();

  const suggestions = await admin.rpc("compute_preventive_suggestions", { p_today: today });
  if (suggestions.error) return errorResponse(suggestions.error);

  const expired = await admin.rpc("expire_quotes", { p_today: today });
  if (expired.error) return errorResponse(expired.error);

  const emailsSent = await deliverPendingNotifications(admin);

  return NextResponse.json(
    ok<CronDailyData>({
      suggestions: suggestions.data ?? 0,
      expiredQuotes: expired.data ?? 0,
      emailsSent,
    }),
  );
}
