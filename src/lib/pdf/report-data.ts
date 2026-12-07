// Datos del informe PDF de mantenimiento y su generación. El informe nunca incluye costos: las consultas de este
// archivo no seleccionan ninguna columna de costo ni tocan tablas de costos.
import { type DocumentProps, renderToBuffer } from "@react-pdf/renderer";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createElement, type ReactElement } from "react";
import { reportPath } from "@/lib/storage/paths";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MaintenanceReport } from "./maintenance-report";

export type ReportLocale = "es" | "en";
export type ReportKind = "draft" | "final";

export type ReportMeasurement = {
  name: string;
  unit: string | null;
  value: string | null;
  isOutOfRange: boolean;
  comment: string | null;
};

export type ReportData = {
  locale: ReportLocale;
  kind: ReportKind;
  organization: {
    name: string;
    legalName: string | null;
    taxId: string | null;
    logoUrl: string | null;
  };
  order: {
    number: string;
    kind: "preventive" | "corrective";
    reason: string | null;
    scheduledAt: string | null;
    startedAt: string | null;
    finishedAt: string | null;
    generalNotes: string | null;
  };
  client: { name: string; site: string; address: string | null };
  equipment: { label: string; type: string | null; measurements: ReportMeasurement[] }[];
  safety: { instruction: string; isCritical: boolean; response: string | null }[];
  activities: string[];
  /** Repuestos usados, solo descripción y cantidad (sin costos). La épica 07 los llena. */
  parts: { name: string; quantity: number; unit: string | null }[];
  photos: { url: string; caption: string | null }[];
  reception: {
    decision: "accepted" | "accepted_with_notes" | "rejected";
    signer: string | null;
    comment: string | null;
    signedAt: string;
    signatureUrl: string | null;
  } | null;
};

type Db = SupabaseClient<Database>;
type Signer = (path: string) => Promise<string | null>;

const SIGNED_URL_SECONDS = 300;

/**
 * Firma cada ruta y conserva solo las que obtuvieron URL, en el mismo orden. Una ruta cuyo `sign` lanza o devuelve
 * null (fila de foto sin objeto en Storage) se omite: el informe se genera sin esa foto.
 */
export async function keepSignedPhotos(paths: string[], sign: Signer): Promise<string[]> {
  const urls = await Promise.all(
    paths.map(async (path) => {
      try {
        return await sign(path);
      } catch {
        return null;
      }
    }),
  );
  return urls.filter((url): url is string => typeof url === "string" && url.length > 0);
}

function signer(supabase: Db, bucket: string): Signer {
  return async (path) => {
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(path, SIGNED_URL_SECONDS);
    return error || !data ? null : data.signedUrl;
  };
}

function resultValue(
  row: {
    value_number: number | null;
    value_text: string | null;
    value_boolean: boolean | null;
  },
  locale: ReportLocale,
): string | null {
  if (row.value_number !== null) return String(row.value_number);
  if (row.value_boolean !== null)
    return row.value_boolean ? (locale === "es" ? "Sí" : "Yes") : "No";
  return row.value_text;
}

/** Arma los datos del informe con el cliente recibido (RLS de quien lo pide). null si la orden no es visible. */
export async function loadReportData(
  supabase: Db,
  orderId: string,
  options: { kind?: ReportKind; locale?: ReportLocale } = {},
): Promise<(ReportData & { organizationId: string; clientId: string }) | null> {
  const { data: order } = await supabase
    .from("work_orders")
    .select(
      "id, organization_id, client_id, number, kind, reason, scheduled_at, started_at, finished_at, general_notes, client_sites(name, address, canton, district, clients(trade_name, preferred_locale))",
    )
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return null;
  const site = order.client_sites;
  const locale = options.locale ?? site?.clients?.preferred_locale ?? "es";

  const [equipment, steps, results, safety, safetyResults, activities, photos, reception] =
    await Promise.all([
      supabase
        .from("work_order_equipment")
        .select("id, equipment(internal_code, location_detail, equipment_types(name))")
        .eq("work_order_id", orderId)
        .eq("is_active", true)
        .order("created_at"),
      supabase
        .from("work_order_checklist_steps")
        .select("id, work_order_equipment_id, position, cp_name, cp_unit")
        .eq("work_order_id", orderId)
        .order("position"),
      supabase
        .from("work_order_results")
        .select("step_id, value_number, value_text, value_boolean, is_out_of_range, comment")
        .eq("work_order_id", orderId),
      supabase
        .from("work_order_safety_steps")
        .select("id, instruction, is_critical")
        .eq("work_order_id", orderId)
        .order("position"),
      supabase
        .from("work_order_safety_results")
        .select("safety_step_id, response")
        .eq("work_order_id", orderId),
      supabase
        .from("work_order_activities")
        .select("description")
        .eq("work_order_id", orderId)
        .eq("is_active", true)
        .order("created_at"),
      supabase
        .from("work_order_photos")
        .select("storage_path, description")
        .eq("work_order_id", orderId)
        .eq("is_active", true)
        .order("taken_at"),
      supabase
        .from("work_receptions")
        .select(
          "decision, signer_name, comment, signed_at, signature_path, profiles!work_receptions_client_user_id_fkey(full_name)",
        )
        .eq("work_order_id", orderId)
        .order("signed_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

  const resultByStep = new Map((results.data ?? []).map((row) => [row.step_id, row]));
  const responseByStep = new Map(
    (safetyResults.data ?? []).map((row) => [row.safety_step_id, row.response]),
  );

  // Fotos: solo las que se pudieron firmar, con su descripción.
  const photoRows = photos.data ?? [];
  const signedByPath = new Map<string, string>();
  const signPhoto = signer(supabase, "order-photos");
  await keepSignedPhotos(
    photoRows.map((row) => row.storage_path),
    async (path) => {
      const url = await signPhoto(path);
      if (url) signedByPath.set(path, url);
      return url;
    },
  );

  const { data: org } = await supabase
    .from("organizations")
    .select("name, legal_name, tax_id, logo_path")
    .eq("id", order.organization_id)
    .maybeSingle();
  const logoUrl = org?.logo_path ? await signer(supabase, "org-assets")(org.logo_path) : null;
  const signatureUrl = reception.data?.signature_path
    ? await signer(supabase, "signatures")(reception.data.signature_path)
    : null;

  return {
    organizationId: order.organization_id,
    clientId: order.client_id,
    locale,
    kind: options.kind ?? "draft",
    organization: {
      name: org?.name ?? "",
      legalName: org?.legal_name ?? null,
      taxId: org?.tax_id ?? null,
      logoUrl,
    },
    order: {
      number: order.number,
      kind: order.kind,
      reason: order.reason,
      scheduledAt: order.scheduled_at,
      startedAt: order.started_at,
      finishedAt: order.finished_at,
      generalNotes: order.general_notes,
    },
    client: {
      name: site?.clients?.trade_name ?? "",
      site: site?.name ?? "",
      address: [site?.address, site?.district, site?.canton].filter(Boolean).join(", ") || null,
    },
    equipment: (equipment.data ?? []).map((item) => ({
      label: item.equipment?.location_detail
        ? `${item.equipment.internal_code} · ${item.equipment.location_detail}`
        : (item.equipment?.internal_code ?? ""),
      type: item.equipment?.equipment_types?.name ?? null,
      measurements: (steps.data ?? [])
        .filter((step) => step.work_order_equipment_id === item.id)
        .map((step) => {
          const result = resultByStep.get(step.id);
          return {
            name: step.cp_name,
            unit: step.cp_unit,
            value: result ? resultValue(result, locale) : null,
            isOutOfRange: result?.is_out_of_range ?? false,
            comment: result?.comment ?? null,
          };
        }),
    })),
    safety: (safety.data ?? []).map((step) => ({
      instruction: step.instruction,
      isCritical: step.is_critical,
      response: responseByStep.get(step.id) ?? null,
    })),
    activities: (activities.data ?? []).map((row) => row.description),
    parts: [],
    photos: photoRows
      .filter((row) => signedByPath.has(row.storage_path))
      .map((row) => ({ url: signedByPath.get(row.storage_path) ?? "", caption: row.description })),
    reception: reception.data
      ? {
          decision: reception.data.decision,
          signer: reception.data.signer_name ?? reception.data.profiles?.full_name ?? null,
          comment: reception.data.comment,
          signedAt: reception.data.signed_at,
          signatureUrl,
        }
      : null,
  };
}

/** Genera el PDF en memoria a partir de los datos. */
export async function renderReport(data: ReportData): Promise<Buffer> {
  const document = createElement(MaintenanceReport, { data }) as ReactElement<DocumentProps>;
  return renderToBuffer(document);
}

/**
 * Genera y guarda una versión nueva del informe. Quien llama ya verificó el permiso del usuario: los datos se leen
 * con su sesión (RLS) y el cliente admin sube el PDF a reports/{org}/{client}/{order}/v{n}-{locale}.pdf, inserta la
 * fila inmutable de work_order_reports (versión = máxima + 1) y actualiza work_orders.report_pdf_path.
 */
export async function generateAndStoreReport(
  orderId: string,
  kind: ReportKind,
): Promise<{ version: number; path: string } | null> {
  const supabase = await createSupabaseServerClient();
  const data = await loadReportData(supabase, orderId, { kind });
  if (!data) return null;
  const pdf = await renderReport(data);
  const admin = createSupabaseAdminClient();

  // Dos intentos: si otra solicitud tomó la misma versión, unique (work_order_id, version) responde 23505.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { data: last } = await admin
      .from("work_order_reports")
      .select("version")
      .eq("work_order_id", orderId)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    const version = (last?.version ?? 0) + 1;
    const path = reportPath(data.organizationId, data.clientId, orderId, version, data.locale);

    const upload = await admin.storage
      .from("reports")
      .upload(path, pdf, { contentType: "application/pdf", upsert: false });
    if (upload.error) {
      if (attempt === 0) continue;
      throw new Error("REPORT_UPLOAD_FAILED");
    }
    const { error } = await admin.from("work_order_reports").insert({
      organization_id: data.organizationId,
      work_order_id: orderId,
      version,
      kind,
      locale: data.locale,
      storage_path: path,
    });
    if (error) {
      await admin.storage.from("reports").remove([path]);
      if (error.code === "23505" && attempt === 0) continue;
      throw new Error("REPORT_INSERT_FAILED");
    }
    await admin.from("work_orders").update({ report_pdf_path: path }).eq("id", orderId);
    return { version, path };
  }
  throw new Error("REPORT_VERSION_CONFLICT");
}
