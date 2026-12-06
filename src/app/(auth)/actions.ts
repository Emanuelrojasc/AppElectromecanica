"use server";

import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { siteEnv } from "@/lib/env";
import { fail, ok, type Result } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const fieldCopy = defineCopy({
  es: { email: "Escriba un correo electrónico válido." },
  en: { email: "Enter a valid email address." },
});

const emailSchema = z.object({ email: z.email() });

export type ResetRequestState = Result<{ message: string }> | null;

/** Pide el enlace de recuperación. Responde lo mismo exista o no el correo. */
export async function requestPasswordReset(
  _prev: ResetRequestState,
  formData: FormData,
): Promise<ResetRequestState> {
  const parsed = emailSchema.safeParse({ email: String(formData.get("email") ?? "").trim() });
  if (!parsed.success) {
    const copy = fieldCopy[resolveLocale(await getLocale())];
    const t = await getTranslations("errors");
    return fail("VALIDATION_FAILED", t("VALIDATION_FAILED"), { email: copy.email });
  }

  const supabase = await createSupabaseServerClient();
  // El resultado se ignora a propósito: un error revelaría si el correo existe.
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${siteEnv().NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/reset-password`,
  });

  const t = await getTranslations("auth.forgot");
  return ok({ message: t("sent") });
}

const passwordSchema = z
  .object({ password: z.string().min(8), confirm: z.string() })
  .refine((value) => value.password === value.confirm, { path: ["confirm"] });

/** Acción de formulario simple: guarda la contraseña nueva de la sesión de recuperación. */
export async function updatePassword(formData: FormData): Promise<void> {
  const parsed = passwordSchema.safeParse({
    password: String(formData.get("password") ?? ""),
    confirm: String(formData.get("confirm") ?? ""),
  });
  if (!parsed.success) {
    const short = parsed.error.issues.some((issue) => issue.path[0] === "password");
    redirect(`/reset-password?error=${short ? "short" : "mismatch"}`);
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/reset-password");

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) redirect("/reset-password?error=failed");

  redirect("/dashboard");
}
