"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { checkRateLimit } from "@/lib/rate-limit";
import { fail, type Result } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const fieldCopy = defineCopy({
  es: {
    email: "Escriba un correo electrónico válido.",
    password: "La contraseña debe tener al menos 8 caracteres.",
  },
  en: {
    email: "Enter a valid email address.",
    password: "The password must be at least 8 characters.",
  },
});

const rateLimitCopy = defineCopy({
  es: "Demasiados intentos. Espere un minuto e intente de nuevo.",
  en: "Too many attempts. Wait a minute and try again.",
});

/** 10 intentos por minuto por IP + correo (blueprint.md §5, Rate limits). */
const LOGIN_LIMIT = 10;
const LOGIN_WINDOW_SECONDS = 60;

/** IP de quien llama: primer valor de x-forwarded-for o, si falta, x-real-ip. */
async function clientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || h.get("x-real-ip")?.trim() || "unknown";
}

const signInSchema = z.object({
  email: z.email(),
  password: z.string().min(8),
});

/** Solo rutas internas: empiezan con "/" y no con "//" ni "/\" (evita redirecciones abiertas). */
function safeNext(value: FormDataEntryValue | null): string | undefined {
  if (typeof value !== "string") return undefined;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return undefined;
  return value;
}

export type SignInState = Result<never> | null;

export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const parsed = signInSchema.safeParse({
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  });

  if (!parsed.success) {
    const copy = fieldCopy[resolveLocale(await getLocale())];
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0]);
      if (field === "email" || field === "password") fields[field] = copy[field];
    }
    const t = await getTranslations("errors");
    return fail("VALIDATION_FAILED", t("VALIDATION_FAILED"), fields);
  }

  const ip = await clientIp();
  const allowed = await checkRateLimit(
    `login:${ip}:${parsed.data.email.toLowerCase()}`,
    LOGIN_LIMIT,
    LOGIN_WINDOW_SECONDS,
  );
  if (!allowed) {
    return fail("RATE_LIMITED", rateLimitCopy[resolveLocale(await getLocale())]);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) {
    // Mismo mensaje exista o no el correo.
    const t = await getTranslations("auth.login");
    return fail("UNAUTHENTICATED", t("invalid"));
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("user_type")
    .eq("id", data.user.id)
    .single();

  const home = profile?.user_type === "client" ? "/portal" : "/dashboard";
  redirect(safeNext(formData.get("next")) ?? home);
}
