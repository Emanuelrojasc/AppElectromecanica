import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { type ExportRow, toCsv, toXlsx } from "@/lib/export/serialize";
import { type ErrorCode, fail, httpStatus, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { crToday } from "@/lib/validation/equipment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Vistas exportables: columnas en el orden exacto de §4.15 y orden de las filas. */
const VIEWS = {
  ordenes: {
    columns: [
      "organizacion",
      "numero",
      "tipo",
      "estado",
      "prioridad",
      "cliente",
      "sede",
      "provincia",
      "programada",
      "inicio",
      "fin",
      "tecnico_lider",
    ],
    orderBy: "numero",
  },
  mediciones: {
    columns: [
      "organizacion",
      "numero_orden",
      "equipo",
      "tipo_equipo",
      "punto_control",
      "unidad",
      "valor",
      "minimo",
      "maximo",
      "fuera_de_rango",
      "registrado",
    ],
    orderBy: "registrado",
  },
  gastos: {
    columns: [
      "organizacion",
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
    ],
    orderBy: "fecha",
  },
  vida_util: {
    columns: [
      "organizacion",
      "equipo",
      "componente",
      "instalado",
      "vida_anios",
      "porcentaje_consumido",
      "fecha_reemplazo_estimada",
      "semaforo",
    ],
    orderBy: "equipo",
  },
  calificaciones: {
    columns: ["organizacion", "numero_orden", "cliente", "puntaje", "comentario", "fecha"],
    orderBy: "fecha",
  },
  costos: {
    columns: [
      "organizacion",
      "numero_orden",
      "precio_repuestos",
      "costo_repuestos",
      "costo_mano_obra",
      "margen",
    ],
    orderBy: "numero_orden",
  },
} as const;

type ViewName = keyof typeof VIEWS;

const querySchema = z.object({ format: z.enum(["csv", "xlsx"]).default("csv") });

/** PostgREST devuelve como máximo max_rows (1000) por consulta: se lee por páginas hasta este tope. */
const PAGE = 1000;
const MAX_ROWS = 50_000;

function failure(code: ErrorCode) {
  return NextResponse.json(fail(code), { status: httpStatus(code) });
}

function isView(value: string): value is ViewName {
  return Object.hasOwn(VIEWS, value);
}

/**
 * GET /api/v1/exports/<view>?format=csv|xlsx → la vista analytics_<view> de la organización activa. Vista
 * desconocida → 404; sin analytics.export → 403; formato inválido → 422. Las filas salen con la sesión: la RLS de
 * las vistas decide qué entra (costos: 0 filas sin costs.view).
 */
export async function GET(request: Request, { params }: RouteContext<"/api/v1/exports/[view]">) {
  const ctx = await getSessionContext();
  if (!ctx) return failure("UNAUTHENTICATED");

  const { view } = await params;
  if (!isView(view)) return failure("NOT_FOUND");
  if (!ctx.org || !ctx.can("analytics.export")) return failure("FORBIDDEN");

  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return failure("VALIDATION_FAILED");
  const { format } = parsed.data;
  const { columns, orderBy } = VIEWS[view];

  const supabase = await createSupabaseServerClient();
  const rows: ExportRow[] = [];
  for (let offset = 0; offset < MAX_ROWS; offset += PAGE) {
    const { data, error } = await supabase
      .from(`analytics_${view}`)
      .select(columns.join(","))
      .eq("organizacion", ctx.org.name)
      .order(orderBy)
      .range(offset, offset + PAGE - 1);
    if (error) {
      const result = toResultError(error);
      return NextResponse.json(result, { status: result.ok ? 500 : httpStatus(result.error.code) });
    }
    const page = (data ?? []) as unknown as ExportRow[];
    rows.push(...page);
    if (page.length < PAGE) break;
  }

  const filename = `${view}-${crToday()}.${format}`;
  const headers = {
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "no-store",
  };

  if (format === "xlsx") {
    const buffer = await toXlsx(columns, rows, view);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        ...headers,
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    });
  }

  return new NextResponse(toCsv(columns, rows), {
    headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" },
  });
}
