"use server";

import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { type ClientInput, clientFormValues, clientSchema } from "@/lib/validation/clients";

const copy = defineCopy({
  es: { duplicate: "Ya existe un cliente con esa identificación." },
  en: { duplicate: "A client with that identification already exists." },
});

function toRow(input: ClientInput) {
  return {
    trade_name: input.tradeName,
    legal_name: input.legalName ?? null,
    id_type: input.idType,
    id_number: input.idNumber,
    billing_email: input.billingEmail ?? null,
    phone: input.phone ?? null,
    preferred_locale: input.preferredLocale,
  };
}

async function parseClient(formData: FormData): Promise<Result<ClientInput>> {
  const parsed = clientSchema.safeParse(clientFormValues(formData));
  if (parsed.success) return ok(parsed.data);
  const fields: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = String(issue.path[0]);
    fields[key] ??= issue.message;
  }
  const t = await getTranslations("errors");
  return fail("VALIDATION_FAILED", t("VALIDATION_FAILED"), fields);
}

async function conflictOr<T>(error: { code?: string; message?: string }): Promise<Result<T>> {
  if (error.code === "23505") {
    return fail("CONFLICT", copy[resolveLocale(await getLocale())].duplicate);
  }
  return toResultError(error);
}

/** Crea un cliente en la organización activa. Exige clients.edit. */
export async function createClient(formData: FormData): Promise<Result<{ id: string }>> {
  const ctx = await requireInternal("clients.edit");
  if (!ctx.org) return fail("NOT_FOUND");
  const input = await parseClient(formData);
  if (!input.ok) return input;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("clients")
    .insert({ organization_id: ctx.org.id, ...toRow(input.data) })
    .select("id")
    .single();
  if (error || !data) return conflictOr(error ?? {});

  revalidatePath("/clients");
  return ok({ id: data.id });
}

/** Actualiza un cliente de la organización activa. Exige clients.edit. */
export async function updateClient(clientId: string, formData: FormData): Promise<Result<void>> {
  const ctx = await requireInternal("clients.edit");
  if (!ctx.org) return fail("NOT_FOUND");
  if (!z.uuid().safeParse(clientId).success) return fail("NOT_FOUND");
  const input = await parseClient(formData);
  if (!input.ok) return input;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("clients")
    .update(toRow(input.data))
    .eq("id", clientId)
    .eq("organization_id", ctx.org.id)
    .select("id");
  if (error) return conflictOr(error);
  if (!data || data.length === 0) return fail("NOT_FOUND");

  revalidatePath("/clients");
  revalidatePath(`/clients/${clientId}`);
  return ok();
}

/** Desactiva un cliente (is_active = false). Exige clients.edit. */
export async function deactivateClient(clientId: string): Promise<Result<void>> {
  const ctx = await requireInternal("clients.edit");
  if (!ctx.org) return fail("NOT_FOUND");
  if (!z.uuid().safeParse(clientId).success) return fail("NOT_FOUND");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("clients")
    .update({ is_active: false })
    .eq("id", clientId)
    .eq("organization_id", ctx.org.id)
    .select("id");
  if (error) return toResultError(error);
  if (!data || data.length === 0) return fail("NOT_FOUND");

  revalidatePath("/clients");
  revalidatePath(`/clients/${clientId}`);
  return ok();
}
