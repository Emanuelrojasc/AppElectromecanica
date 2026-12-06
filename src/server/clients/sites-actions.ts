"use server";

import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { type ZodType, z } from "zod";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { fail, ok, type Result, toResultError } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  type ContactInput,
  contactSchema,
  type SiteInput,
  siteSchema,
} from "@/lib/validation/sites";

const copy = defineCopy({
  es: { primaryTaken: "Ese cliente ya tiene un contacto principal." },
  en: { primaryTaken: "That client already has a primary contact." },
});

type DbError = { code?: string; message?: string };

async function parse<T>(schema: ZodType<T>, input: unknown): Promise<Result<T>> {
  const parsed = schema.safeParse(input);
  if (parsed.success) return ok(parsed.data);
  const fields: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    fields[String(issue.path[0])] ??= issue.message;
  }
  const t = await getTranslations("errors");
  return fail("VALIDATION_FAILED", t("VALIDATION_FAILED"), fields);
}

/** 23503: el cliente o la sede no existen en la organización activa → 404, nunca detalle. */
async function mapError<T>(error: DbError, conflictMessage?: string): Promise<Result<T>> {
  if (error.code === "23503") return fail("NOT_FOUND");
  if (error.code === "23505" && conflictMessage) return fail("CONFLICT", conflictMessage);
  return toResultError(error);
}

function siteRow(input: SiteInput) {
  return {
    name: input.name,
    province: input.province,
    canton: input.canton,
    district: input.district,
    address: input.address ?? null,
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
  };
}

function contactRow(input: ContactInput) {
  return {
    name: input.name,
    position: input.position ?? null,
    email: input.email ?? null,
    phone: input.phone ?? null,
    is_primary: input.isPrimary,
    receives_reports: input.receivesReports,
    locale: input.locale,
  };
}

async function primaryTakenMessage(): Promise<string> {
  return copy[resolveLocale(await getLocale())].primaryTaken;
}

const isUuid = (value: string) => z.uuid().safeParse(value).success;

/** Agrega una sede al cliente. Exige clients.edit. */
export async function createSite(
  clientId: string,
  input: unknown,
): Promise<Result<{ id: string }>> {
  const ctx = await requireInternal("clients.edit");
  if (!ctx.org || !isUuid(clientId)) return fail("NOT_FOUND");
  const parsed = await parse(siteSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("client_sites")
    .insert({ organization_id: ctx.org.id, client_id: clientId, ...siteRow(parsed.data) })
    .select("id")
    .single();
  if (error || !data) return mapError(error ?? {});

  revalidatePath(`/clients/${clientId}`);
  return ok({ id: data.id });
}

/** Actualiza una sede de la organización activa. Exige clients.edit. */
export async function updateSite(siteId: string, input: unknown): Promise<Result<void>> {
  const ctx = await requireInternal("clients.edit");
  if (!ctx.org || !isUuid(siteId)) return fail("NOT_FOUND");
  const parsed = await parse(siteSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("client_sites")
    .update(siteRow(parsed.data))
    .eq("id", siteId)
    .eq("organization_id", ctx.org.id)
    .select("client_id");
  if (error) return mapError(error);
  const row = data?.[0];
  if (!row) return fail("NOT_FOUND");

  revalidatePath(`/clients/${row.client_id}`);
  return ok();
}

/** Agrega un contacto al cliente. Exige clients.edit; un segundo principal → CONFLICT. */
export async function createContact(
  clientId: string,
  input: unknown,
): Promise<Result<{ id: string }>> {
  const ctx = await requireInternal("clients.edit");
  if (!ctx.org || !isUuid(clientId)) return fail("NOT_FOUND");
  const parsed = await parse(contactSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("client_contacts")
    .insert({ organization_id: ctx.org.id, client_id: clientId, ...contactRow(parsed.data) })
    .select("id")
    .single();
  if (error || !data) return mapError(error ?? {}, await primaryTakenMessage());

  revalidatePath(`/clients/${clientId}`);
  return ok({ id: data.id });
}

/** Actualiza un contacto de la organización activa. Exige clients.edit. */
export async function updateContact(contactId: string, input: unknown): Promise<Result<void>> {
  const ctx = await requireInternal("clients.edit");
  if (!ctx.org || !isUuid(contactId)) return fail("NOT_FOUND");
  const parsed = await parse(contactSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("client_contacts")
    .update(contactRow(parsed.data))
    .eq("id", contactId)
    .eq("organization_id", ctx.org.id)
    .select("client_id");
  if (error) return mapError(error, await primaryTakenMessage());
  const row = data?.[0];
  if (!row) return fail("NOT_FOUND");

  revalidatePath(`/clients/${row.client_id}`);
  return ok();
}
