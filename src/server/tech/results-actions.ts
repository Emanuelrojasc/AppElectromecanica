"use server";

import { getLocale } from "next-intl/server";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parseDecimal } from "@/lib/tech/range";
import { type ResultInput, resultSchema } from "@/lib/validation/tech";

const copy = defineCopy({
  es: {
    number: "Ingrese un número válido.",
    boolean: "Elija Sí o No.",
    text: "Escriba un valor.",
    option: "Elija una de las opciones.",
    photo: "Este paso se responde con una foto.",
    notInProgress: "La orden no está en progreso.",
  },
  en: {
    number: "Enter a valid number.",
    boolean: "Choose Yes or No.",
    text: "Enter a value.",
    option: "Choose one of the options.",
    photo: "This step is answered with a photo.",
    notInProgress: "The order is not in progress.",
  },
});

type Values = {
  value_number: number | null;
  value_boolean: boolean | null;
  value_text: string | null;
};

/**
 * Registra (o corrige) el resultado de un paso del checklist. Valida el valor según cp_data_type del snapshot;
 * el trigger calcula is_out_of_range y la política exige la orden en progreso y asignada.
 */
export async function recordResult(input: ResultInput): Promise<Result<{ isOutOfRange: boolean }>> {
  const c = copy[resolveLocale(await getLocale())];
  const ctx = await requireInternal();
  if (!ctx.org || !ctx.can("orders.execute")) return fail("NOT_FOUND");
  const parsed = resultSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");
  const { orderId, stepId, value, comment } = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data: step } = await supabase
    .from("work_order_checklist_steps")
    .select("id, organization_id, cp_data_type, cp_options")
    .eq("id", stepId)
    .eq("work_order_id", orderId)
    .maybeSingle();
  if (!step) return fail("NOT_FOUND");

  const invalid = (message: string) =>
    fail<{ isOutOfRange: boolean }>("VALIDATION_FAILED", message, { value: message });
  const empty: Values = { value_number: null, value_boolean: null, value_text: null };
  let values: Values;
  switch (step.cp_data_type) {
    case "number": {
      const number = typeof value === "string" ? parseDecimal(value) : undefined;
      if (number === undefined) return invalid(c.number);
      values = { ...empty, value_number: number };
      break;
    }
    case "boolean":
      if (typeof value !== "boolean") return invalid(c.boolean);
      values = { ...empty, value_boolean: value };
      break;
    case "option": {
      const options = Array.isArray(step.cp_options) ? step.cp_options.map(String) : [];
      if (typeof value !== "string" || !options.includes(value)) return invalid(c.option);
      values = { ...empty, value_text: value };
      break;
    }
    case "text":
      if (typeof value !== "string" || value.trim() === "") return invalid(c.text);
      values = { ...empty, value_text: value.trim() };
      break;
    default:
      return invalid(c.photo);
  }

  const { data, error } = await supabase
    .from("work_order_results")
    .upsert(
      {
        organization_id: step.organization_id,
        work_order_id: orderId,
        step_id: stepId,
        ...values,
        comment: comment ?? null,
        recorded_by: ctx.profile.id,
      },
      { onConflict: "step_id" },
    )
    .select("is_out_of_range")
    .single();
  if (error?.code === "42501") return fail("FORBIDDEN", c.notInProgress);
  if (error || !data) return toResultError(error ?? {});
  return ok({ isOutOfRange: data.is_out_of_range });
}
