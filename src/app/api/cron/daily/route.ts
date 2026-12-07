import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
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

// Cron diario de Vercel: sugerencias preventivas. Desde el paso 57 también vence cotizaciones y envía correos.
export async function GET(request: Request) {
  if (!isAuthorized(request.headers.get("authorization"))) {
    return NextResponse.json(fail("UNAUTHENTICATED"), { status: httpStatus("UNAUTHENTICATED") });
  }

  const { data, error } = await createSupabaseAdminClient().rpc("compute_preventive_suggestions", {
    p_today: costaRicaToday(),
  });
  if (error) {
    const result = toResultError(error);
    const status = result.ok ? 500 : httpStatus(result.error.code);
    return NextResponse.json(result, { status });
  }

  return NextResponse.json(
    ok<CronDailyData>({ suggestions: data ?? 0, expiredQuotes: 0, emailsSent: 0 }),
  );
}
