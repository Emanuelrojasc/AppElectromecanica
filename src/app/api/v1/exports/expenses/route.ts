import { NextResponse } from "next/server";
import writeXlsxFile from "write-excel-file/node";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { type ErrorCode, fail, httpStatus, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { costaRicaToday } from "@/lib/validation/expenses";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Columnas en este orden exacto (contrato del paso 60). */
const COLUMNS = [
  "numero_orden",
  "categoria",
  "fecha",
  "proveedor",
  "monto",
  "moneda",
  "estado",
  "reembolsable",
  "facturable",
  "tecnico",
] as const;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const querySchema = z
  .object({
    format: z.enum(["csv", "xlsx"]).default("csv"),
    from: isoDate.optional(),
    to: isoDate.optional(),
  })
  .transform((value) => {
    const today = costaRicaToday();
    return { format: value.format, from: value.from ?? today, to: value.to ?? today };
  })
  .refine((value) => value.from <= value.to);

type Cell = string | number;

function failure(code: ErrorCode) {
  return NextResponse.json(fail(code), { status: httpStatus(code) });
}

/** Campo CSV: entre comillas si lleva coma, comillas o salto de línea. */
function csvField(value: Cell): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * GET ?format=csv|xlsx&from=&to= → viáticos de la organización activa con fecha de gasto en el rango (por defecto,
 * hoy en Costa Rica). Exige expenses.export; las filas salen con la sesión, así que la RLS decide qué gastos entran.
 */
export async function GET(request: Request) {
  const ctx = await getSessionContext();
  if (!ctx) return failure("UNAUTHENTICATED");
  if (!ctx.org || !ctx.can("expenses.export")) return failure("FORBIDDEN");

  const params = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = querySchema.safeParse(params);
  if (!parsed.success) return failure("VALIDATION_FAILED");
  const { format, from, to } = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("expenses")
    .select(
      "spent_on, vendor, amount, currency, status, reimbursable, billable, work_orders(number), expense_categories(name), profiles!expenses_submitted_by_fkey(full_name)",
    )
    .eq("organization_id", ctx.org.id)
    .gte("spent_on", from)
    .lte("spent_on", to)
    .order("spent_on")
    .limit(10_000);
  if (error) {
    const result = toResultError(error);
    return NextResponse.json(result, { status: result.ok ? 500 : httpStatus(result.error.code) });
  }

  const rows: Cell[][] = (data ?? []).map((row) => [
    row.work_orders?.number ?? "",
    row.expense_categories?.name ?? "",
    row.spent_on,
    row.vendor ?? "",
    Number(row.amount),
    row.currency,
    row.status,
    row.reimbursable ? "si" : "no",
    row.billable ? "si" : "no",
    row.profiles?.full_name ?? "",
  ]);
  const filename = `viaticos-${from}-${to}.${format}`;
  const headers = {
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "no-store",
  };

  if (format === "xlsx") {
    const buffer = await writeXlsxFile([[...COLUMNS], ...rows], { sheet: "viaticos" }).toBuffer();
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        ...headers,
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    });
  }

  const lines = [COLUMNS.join(","), ...rows.map((row) => row.map(csvField).join(","))];
  return new NextResponse(`﻿${lines.join("\r\n")}\r\n`, {
    headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" },
  });
}
