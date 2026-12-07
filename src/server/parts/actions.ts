"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { requireInternal } from "@/lib/auth/guards";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PART_MESSAGES, partFormValues, partSchema } from "@/lib/validation/parts";

const PATH = "/parts";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Crea o actualiza un repuesto de la organización activa (templates.edit). El costo se guarda en part_costs solo si
 * viene y el usuario tiene costs.view; si no, se ignora y nunca se toca el costo existente.
 */
export async function savePart(formData: FormData): Promise<Result<{ id: string }>> {
  const ctx = await requireInternal("templates.edit");
  if (!ctx.org) return fail("NOT_FOUND");
  const parsed = partSchema.safeParse(partFormValues(formData));
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0])] ??= issue.message;
    const t = await getTranslations("errors");
    return fail("VALIDATION_FAILED", t("VALIDATION_FAILED"), fields);
  }
  const { partId, unitCost, salePrice, ...rest } = parsed.data;
  const row = { ...rest, sale_price: salePrice };

  const supabase = await createSupabaseServerClient();
  const saved = partId
    ? await supabase
        .from("parts")
        .update(row)
        .eq("id", partId)
        .eq("organization_id", ctx.org.id)
        .select("id")
        .maybeSingle()
    : await supabase
        .from("parts")
        .insert({ organization_id: ctx.org.id, ...row })
        .select("id")
        .single();
  if (saved.error?.code === "23505") {
    return fail("VALIDATION_FAILED", PART_MESSAGES.duplicate, { code: PART_MESSAGES.duplicate });
  }
  if (saved.error) return toResultError(saved.error);
  if (!saved.data) return fail("NOT_FOUND");

  if (unitCost !== undefined && ctx.can("costs.view")) {
    const { error } = await supabase
      .from("part_costs")
      .upsert(
        { organization_id: ctx.org.id, part_id: saved.data.id, unit_cost: unitCost },
        { onConflict: "part_id" },
      );
    if (error) return toResultError(error);
  }
  revalidatePath(PATH);
  return ok({ id: saved.data.id });
}

/** Desactiva un repuesto del catálogo (templates.edit). Las órdenes que lo usaron conservan su snapshot. */
export async function deactivatePart(partId: string): Promise<Result<void>> {
  const ctx = await requireInternal("templates.edit");
  if (!ctx.org || !UUID.test(partId)) return fail("NOT_FOUND");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("parts")
    .update({ is_active: false })
    .eq("id", partId)
    .eq("organization_id", ctx.org.id)
    .select("id");
  if (error) return toResultError(error);
  if (!data || data.length === 0) return fail("NOT_FOUND");
  revalidatePath(PATH);
  return ok();
}
