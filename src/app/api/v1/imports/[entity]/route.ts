import { NextResponse } from "next/server";
import { getLocale } from "next-intl/server";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { getSessionContext, type SessionContext } from "@/lib/auth/session";
import { type ParseError, parseImportFile } from "@/lib/import/parse";
import {
  type ImportEntity,
  isImportEntity,
  templateCsv,
  templateXlsx,
} from "@/lib/import/templates";
import { type ImportError, normalizeRows, validateRows } from "@/lib/import/validate";
import { type ErrorCode, fail, httpStatus, ok, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 5 * 1024 * 1024;

const copy = defineCopy({
  es: {
    UNSUPPORTED_FILE: "Use un archivo .xlsx o .csv.",
    TOO_MANY_ROWS: "El archivo tiene más de 2000 filas. Divídalo en varios archivos.",
    INVALID_FILE: "No pudimos leer el archivo. Revise que sea un .xlsx válido.",
    tooLarge: "El archivo pesa más de 5 MB.",
    noFile: "Elija un archivo.",
    hasErrors: "El archivo tiene errores. Corríjalos e intente de nuevo; no se importó nada.",
    unresolved:
      "Hay filas que apuntan a un cliente, sede o tipo de equipo que no existe. No se importó nada.",
    duplicate: "Hay filas que ya existen en el sistema. No se importó nada.",
  },
  en: {
    UNSUPPORTED_FILE: "Use an .xlsx or .csv file.",
    TOO_MANY_ROWS: "The file has more than 2000 rows. Split it into several files.",
    INVALID_FILE: "We could not read the file. Check that it is a valid .xlsx.",
    tooLarge: "The file is larger than 5 MB.",
    noFile: "Choose a file.",
    hasErrors: "The file has errors. Fix them and try again; nothing was imported.",
    unresolved:
      "Some rows point to a client, site or equipment type that does not exist. Nothing was imported.",
    duplicate: "Some rows already exist. Nothing was imported.",
  },
});

type RouteContext = { params: Promise<{ entity: string }> };

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status });
}

function failure(code: ErrorCode, message?: string, extra?: Record<string, unknown>) {
  return json({ ...fail(code, message), ...extra }, httpStatus(code));
}

/** Entidad válida (404), sesión (401) e imports.run en la organización activa (403). */
async function authorize(
  params: RouteContext["params"],
): Promise<
  | { entity: ImportEntity; ctx: SessionContext & { org: NonNullable<SessionContext["org"]> } }
  | Response
> {
  const { entity } = await params;
  if (!isImportEntity(entity)) return failure("NOT_FOUND");
  const ctx = await getSessionContext();
  if (!ctx) return failure("UNAUTHENTICATED");
  if (ctx.profile.user_type !== "internal" || !ctx.org || !ctx.can("imports.run")) {
    return failure("FORBIDDEN");
  }
  return { entity, ctx: { ...ctx, org: ctx.org } };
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

/** Celdas vacías fuera: así `r ->> 'columna'` es null en import_rows y aplica sus valores por defecto. */
function withoutEmpty(rows: Record<string, string>[]): Record<string, string>[] {
  return rows.map((row) =>
    Object.fromEntries(Object.entries(row).filter(([, value]) => value !== "")),
  );
}

/** GET ?template=xlsx|csv → la plantilla vacía de la entidad. */
export async function GET(request: Request, context: RouteContext) {
  const auth = await authorize(context.params);
  if (auth instanceof Response) return auth;
  const format = new URL(request.url).searchParams.get("template");
  if (format !== "xlsx" && format !== "csv") return failure("NOT_FOUND");

  const fileName = `plantilla-${auth.entity}.${format}`;
  const body =
    format === "xlsx" ? new Uint8Array(await templateXlsx(auth.entity)) : templateCsv(auth.entity);
  return new Response(body, {
    headers: {
      "Content-Type":
        format === "xlsx"
          ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          : "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}

/**
 * POST multipart (`file`, `mode=validate|import`). Valida todo el archivo; con `import` y sin errores
 * hace una sola llamada a import_rows (una transacción: cualquier fila inválida aborta el lote).
 */
export async function POST(request: Request, context: RouteContext) {
  const auth = await authorize(context.params);
  if (auth instanceof Response) return auth;
  if (!sameOrigin(request)) return failure("FORBIDDEN");
  const c = copy[resolveLocale(await getLocale())];

  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BYTES + 64 * 1024) return failure("VALIDATION_FAILED", c.tooLarge);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const mode = form?.get("mode") === "import" ? "import" : "validate";
  if (!(file instanceof File) || file.size === 0) return failure("VALIDATION_FAILED", c.noFile);
  if (file.size > MAX_BYTES) return failure("VALIDATION_FAILED", c.tooLarge);

  const parsed = await parseImportFile(file.name, Buffer.from(await file.arrayBuffer()));
  if (!parsed.ok) return failure("VALIDATION_FAILED", c[parsed.error satisfies ParseError]);

  const errors: ImportError[] = validateRows(auth.entity, parsed.headers, parsed.rows);
  const report = { rows: parsed.rows.length, errors };
  if (mode === "validate") return json(ok(report));
  if (errors.length > 0) return failure("VALIDATION_FAILED", c.hasErrors, { report });

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("import_rows", {
    p_org: auth.ctx.org.id,
    p_entity: auth.entity,
    p_rows: withoutEmpty(normalizeRows(parsed.rows)),
  });
  if (error) {
    if (error.code === "23503") return failure("VALIDATION_FAILED", c.unresolved);
    if (error.code === "23505") return failure("CONFLICT", c.duplicate);
    const result = toResultError(error);
    return json(result, result.ok ? 200 : httpStatus(result.error.code));
  }
  return json(ok({ imported: data ?? 0 }));
}
