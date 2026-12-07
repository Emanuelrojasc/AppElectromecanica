"use server";

import { revalidatePath } from "next/cache";
import { requireInternal, requireUser } from "@/lib/auth/guards";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  type NotificationIdInput,
  notificationIdSchema,
  type SuggestionIdInput,
  suggestionIdSchema,
} from "@/lib/validation/preventive";

/** Descarta una sugerencia abierta. Exige orders.create; una fila invisible por RLS → NOT_FOUND. */
export async function dismissSuggestion(input: SuggestionIdInput): Promise<Result<void>> {
  const ctx = await requireInternal();
  if (!ctx.org || !ctx.can("orders.create")) return fail("NOT_FOUND");
  const parsed = suggestionIdSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("preventive_suggestions")
    .update({ status: "dismissed" })
    .eq("id", parsed.data.id)
    .eq("status", "open")
    .select("id");
  if (error) return toResultError(error);
  if (!data?.[0]) return fail("NOT_FOUND");

  revalidatePath("/preventive");
  return ok();
}

/** Marca como leído un aviso propio. */
export async function markNotificationRead(input: NotificationIdInput): Promise<Result<void>> {
  const ctx = await requireUser();
  const parsed = notificationIdSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", parsed.data.id)
    .eq("user_id", ctx.profile.id)
    .select("id");
  if (error) return toResultError(error);
  if (!data?.[0]) return fail("NOT_FOUND");
  return ok();
}

/** Marca como leídos todos los avisos propios sin leer. Devuelve cuántos cambió. */
export async function markAllRead(): Promise<Result<{ count: number }>> {
  const ctx = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", ctx.profile.id)
    .is("read_at", null)
    .select("id");
  if (error) return toResultError(error);
  return ok({ count: data?.length ?? 0 });
}
