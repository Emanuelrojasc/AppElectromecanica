import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveLocale } from "@/i18n/locale";
import { getSessionContext } from "@/lib/auth/session";
import { type QuotePdfData, renderQuotePdf } from "@/lib/pdf/quote";
import { type ErrorCode, fail, httpStatus } from "@/lib/result";
import { quotePdfPath } from "@/lib/storage/paths";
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

/**
 * GET → 302 a una URL firmada (5 minutos) del PDF de la cotización. La cotización se lee con la sesión: RLS deja ver
 * al personal con quotes.create y al usuario del cliente con portal.quotes (sin borradores); invisible → 404.
 * Sin pdf_path, se genera y se sube con el cliente admin a quotes/{org}/{client}/{quote}.pdf. Un borrador se genera
 * de nuevo en cada pedido y no fija pdf_path, porque sus ítems todavía cambian.
 */
export async function GET(_request: Request, context: RouteContext) {
  const ctx = await getSessionContext();
  if (!ctx) return failure("UNAUTHENTICATED");
  const parsed = paramsSchema.safeParse(await context.params);
  if (!parsed.success) return failure("NOT_FOUND");

  const supabase = await createSupabaseServerClient();
  const { data: quote } = await supabase
    .from("quotes")
    .select(
      "id, organization_id, client_id, number, description, valid_until, currency, subtotal, tax, total, status, pdf_path",
    )
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!quote) return failure("NOT_FOUND");

  // Visibilidad verificada con la sesión: recién ahora el cliente admin.
  const admin = createSupabaseAdminClient();
  let path = quote.status === "draft" ? null : quote.pdf_path;
  if (!path) {
    try {
      path = await generate(admin, quote, resolveLocale(ctx.profile.locale ?? undefined));
    } catch {
      return failure("INTERNAL");
    }
    if (quote.status !== "draft") {
      await admin.from("quotes").update({ pdf_path: path }).eq("id", quote.id);
    }
  }

  const { data: signed, error } = await admin.storage
    .from("quotes")
    .createSignedUrl(path, SIGNED_URL_SECONDS);
  if (error || !signed) return failure("NOT_FOUND");
  return NextResponse.redirect(signed.signedUrl, {
    status: 302,
    headers: { "Cache-Control": "no-store" },
  });
}

type QuoteRow = {
  id: string;
  organization_id: string;
  client_id: string;
  number: string;
  description: string;
  valid_until: string;
  currency: string;
  subtotal: number;
  tax: number;
  total: number;
};

async function generate(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  quote: QuoteRow,
  locale: "es" | "en",
): Promise<string> {
  const [{ data: org }, { data: client }, { data: items }] = await Promise.all([
    admin
      .from("organizations")
      .select("name, legal_name, tax_id, logo_path, tax_rate")
      .eq("id", quote.organization_id)
      .maybeSingle(),
    admin.from("clients").select("trade_name").eq("id", quote.client_id).maybeSingle(),
    admin
      .from("quote_items")
      .select("description, quantity, unit_price, is_tax_exempt")
      .eq("quote_id", quote.id)
      .eq("is_active", true)
      .order("created_at"),
  ]);
  const logo = org?.logo_path
    ? await admin.storage.from("org-assets").createSignedUrl(org.logo_path, SIGNED_URL_SECONDS)
    : null;

  const data: QuotePdfData = {
    locale,
    organization: {
      name: org?.name ?? "",
      legalName: org?.legal_name ?? null,
      taxId: org?.tax_id ?? null,
      logoUrl: logo?.data?.signedUrl ?? null,
    },
    quote: {
      number: quote.number,
      description: quote.description,
      validUntil: quote.valid_until,
      currency: quote.currency,
      subtotal: Number(quote.subtotal),
      tax: Number(quote.tax),
      total: Number(quote.total),
      taxRate: Number(org?.tax_rate ?? 13),
    },
    clientName: client?.trade_name ?? "",
    items: (items ?? []).map((item) => ({
      description: item.description,
      quantity: Number(item.quantity),
      unitPrice: Number(item.unit_price),
      isTaxExempt: item.is_tax_exempt,
    })),
  };
  const pdf = await renderQuotePdf(data);
  const path = quotePdfPath(quote.organization_id, quote.client_id, quote.id);
  const upload = await admin.storage
    .from("quotes")
    .upload(path, pdf, { contentType: "application/pdf", upsert: true });
  if (upload.error) throw new Error("QUOTE_UPLOAD_FAILED");
  return path;
}
