"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { requireInternal } from "@/lib/auth/guards";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { replaceComponentSchema } from "@/lib/validation/components";

/**
 * Registra el reemplazo de un componente con `replace_component`: inserta el historial, suma un ciclo y fija la
 * fecha de referencia de vida en la del reemplazo. Exige equipment.edit (guard y función). Otra organización → 404.
 */
export async function replaceComponent(
  componentId: string,
  replacedOn: string,
  reason: string,
  evidencePath?: string,
): Promise<Result<{ id: string }>> {
  await requireInternal("equipment.edit");
  const parsed = replaceComponentSchema.safeParse({
    componentId,
    replacedOn,
    reason,
    evidencePath,
  });
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0])] ??= issue.message;
    if (fields.componentId) return fail("NOT_FOUND");
    const t = await getTranslations("errors");
    return fail("VALIDATION_FAILED", t("VALIDATION_FAILED"), fields);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("replace_component", {
    p_component: parsed.data.componentId,
    p_replaced_on: parsed.data.replacedOn,
    p_reason: parsed.data.reason,
    p_evidence: parsed.data.evidencePath,
  });
  if (error?.code === "P0002") return fail("NOT_FOUND");
  if (error || !data) return toResultError(error ?? {});

  const { data: component } = await supabase
    .from("equipment_components")
    .select("equipment_id")
    .eq("id", parsed.data.componentId)
    .maybeSingle();
  if (component) revalidatePath(`/equipment/${component.equipment_id}/components`);
  return ok({ id: data });
}
