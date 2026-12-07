import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { TechWizard } from "@/components/tech/tech-wizard";
import type { WizardData } from "@/components/tech/wizard-types";
import { resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { type OrderStatus, statusLabel } from "@/lib/orders/state-machine";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  addActivity,
  closeReadiness,
  completeOrder,
  removeActivity,
  saveGeneralNotes,
} from "@/server/tech/close-actions";
import { addOrderPart, listParts, removeOrderPart } from "@/server/tech/parts-actions";
import { photoUrls, registerPhoto, requestPhotoUpload } from "@/server/tech/photo-actions";
import { recordResult } from "@/server/tech/results-actions";
import {
  recordSafetyResult,
  requestEvidenceUpload,
  resumeWork,
  startWork,
  stopWork,
} from "@/server/tech/safety-actions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Result = {
  step_id: string;
  value_number: number | null;
  value_text: string | null;
  value_boolean: boolean | null;
  is_out_of_range: boolean;
};

function display(result: Result | undefined, yes: string, no: string): string | null {
  if (!result) return null;
  if (result.value_number !== null) return String(result.value_number);
  if (result.value_boolean !== null) return result.value_boolean ? yes : no;
  return result.value_text;
}

// Wizard del técnico: solo para órdenes asignadas al usuario (otra → 404).
export default async function TechOrderPage({ params }: PageProps<"/tech/orders/[id]">) {
  const ctx = await requireInternal("orders.execute");
  const locale = resolveLocale(await getLocale());
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createSupabaseServerClient();
  const { data: assignment } = await supabase
    .from("work_order_assignments")
    .select("id")
    .eq("work_order_id", id)
    .eq("user_id", ctx.profile.id)
    .eq("is_active", true)
    .maybeSingle();
  if (!assignment) notFound();

  const [order, equipment, checklist, results, safety, safetyResults, activities, parts] =
    await Promise.all([
      supabase
        .from("work_orders")
        .select("id, number, status, general_notes, client_sites(name, clients(trade_name))")
        .eq("id", id)
        .maybeSingle(),
      supabase
        .from("work_order_equipment")
        .select("id, equipment(internal_code, location_detail)")
        .eq("work_order_id", id)
        .order("created_at"),
      supabase
        .from("work_order_checklist_steps")
        .select(
          "id, work_order_equipment_id, position, cp_name, cp_unit, instruction, is_required, cp_data_type, cp_min, cp_max, cp_options, requires_photo",
        )
        .eq("work_order_id", id)
        .order("position"),
      supabase
        .from("work_order_results")
        .select("step_id, value_number, value_text, value_boolean, is_out_of_range")
        .eq("work_order_id", id),
      supabase
        .from("work_order_safety_steps")
        .select("id, position, instruction, is_critical, kind, response_type, requires_evidence")
        .eq("work_order_id", id)
        .order("position"),
      supabase
        .from("work_order_safety_results")
        .select("safety_step_id, response, evidence_path")
        .eq("work_order_id", id),
      supabase
        .from("work_order_activities")
        .select("id, description")
        .eq("work_order_id", id)
        .eq("is_active", true)
        .order("created_at"),
      // Solo nombre y cantidad: el precio y el costo del snapshot no llegan al técnico.
      supabase
        .from("work_order_parts")
        .select("id, quantity, parts(name)")
        .eq("work_order_id", id)
        .eq("is_active", true)
        .order("created_at"),
    ]);
  if (!order.data) notFound();

  const yes = locale === "en" ? "Yes" : "Sí";
  const no = "No";
  const resultByStep = new Map((results.data ?? []).map((r) => [r.step_id, r as Result]));
  const evidenceByStep = new Set(
    (safetyResults.data ?? []).filter((r) => r.evidence_path).map((r) => r.safety_step_id),
  );
  const responseByStep = new Map(
    (safetyResults.data ?? []).map((r) => [r.safety_step_id, r.response]),
  );
  const site = order.data.client_sites;

  const data: WizardData = {
    order: {
      id: order.data.id,
      number: order.data.number,
      status: order.data.status,
      statusLabel: statusLabel[order.data.status as OrderStatus][locale],
      place: [site?.clients?.trade_name, site?.name].filter(Boolean).join(" · "),
      generalNotes: order.data.general_notes ?? "",
    },
    safety: (safety.data ?? []).map((step) => ({
      id: step.id,
      position: step.position,
      instruction: step.instruction,
      isCritical: step.is_critical,
      kind: step.kind,
      responseType: step.response_type,
      requiresEvidence: step.requires_evidence,
      response: responseByStep.get(step.id) ?? null,
      hasEvidence: evidenceByStep.has(step.id),
    })),
    equipment: (equipment.data ?? []).map((item) => ({
      id: item.id,
      label: item.equipment?.location_detail
        ? `${item.equipment.internal_code} · ${item.equipment.location_detail}`
        : (item.equipment?.internal_code ?? ""),
      steps: (checklist.data ?? [])
        .filter((step) => step.work_order_equipment_id === item.id)
        .map((step) => {
          const result = resultByStep.get(step.id);
          return {
            id: step.id,
            position: step.position,
            name: step.cp_name,
            unit: step.cp_unit,
            instruction: step.instruction,
            isRequired: step.is_required,
            value: display(result, yes, no),
            isOutOfRange: result?.is_out_of_range ?? false,
            dataType: step.cp_data_type,
            min: step.cp_min === null ? null : Number(step.cp_min),
            max: step.cp_max === null ? null : Number(step.cp_max),
            options: Array.isArray(step.cp_options) ? step.cp_options.map(String) : [],
            requiresPhoto: step.requires_photo,
            raw: !result
              ? null
              : result.value_boolean !== null
                ? result.value_boolean
                : result.value_number !== null
                  ? String(result.value_number)
                  : result.value_text,
          };
        }),
    })),
    activities: (activities.data ?? []).map((a) => ({ id: a.id, description: a.description })),
    parts: (parts.data ?? []).map((p) => ({
      id: p.id,
      name: p.parts?.name ?? "",
      quantity: Number(p.quantity),
    })),
  };

  return (
    <TechWizard
      data={data}
      actions={{
        requestEvidenceUpload,
        recordSafetyResult,
        startWork,
        stopWork,
        resumeWork,
        recordResult,
        requestPhotoUpload,
        registerPhoto,
        photoUrls,
        addActivity,
        removeActivity,
        saveGeneralNotes,
        closeReadiness,
        completeOrder,
        listParts,
        addOrderPart,
        removeOrderPart,
      }}
    />
  );
}
