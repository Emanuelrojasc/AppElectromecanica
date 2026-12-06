import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const copy = defineCopy({
  es: {
    password: "Contraseña nueva (opcional)",
    hint: "Escríbala si aún no tiene una. Mínimo 8 caracteres.",
  },
  en: {
    password: "New password (optional)",
    hint: "Enter one if you do not have it yet. At least 8 characters.",
  },
});

function selfUrl(token: string, error?: string) {
  const query = new URLSearchParams({ token });
  if (error) query.set("error", error);
  return `/accept-invite?${query.toString()}`;
}

async function acceptInvitation(formData: FormData) {
  "use server";
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  if (!token) redirect(selfUrl(token, "invalid"));
  if (password && password.length < 8) redirect(selfUrl(token, "short"));

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(selfUrl(token))}`);

  if (password) {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) redirect(selfUrl(token, "failed"));
  }

  const { error } = await supabase.rpc("accept_invitation", { p_token: token });
  if (error) redirect(selfUrl(token, error.code === "MM007" ? "invalid" : "failed"));

  const { data: profile } = await supabase
    .from("profiles")
    .select("user_type")
    .eq("id", user.id)
    .single();
  redirect(profile?.user_type === "client" ? "/portal" : "/dashboard");
}

export default async function AcceptInvitePage({ searchParams }: PageProps<"/accept-invite">) {
  const { token: rawToken, error } = await searchParams;
  const token = typeof rawToken === "string" ? rawToken : "";

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(selfUrl(token))}`);

  const t = await getTranslations("auth.invite");
  const tReset = await getTranslations("auth.reset");
  const tErrors = await getTranslations("errors");
  const c = copy[resolveLocale(await getLocale())];

  const invalid = error === "invalid" || !token;
  const passwordError = error === "short" ? tReset("short") : undefined;
  const formError = error === "failed" ? tErrors("INTERNAL") : undefined;

  return (
    <main id="main" className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo size={48} priority />
        </div>
        <div className="rounded-lg border border-border bg-surface p-6">
          <h1 className="mb-2 text-2xl font-bold tracking-[-0.025em] text-fg">{t("title")}</h1>
          <p className="mb-6 text-sm text-fg-muted">{t("description")}</p>

          {invalid ? (
            <p
              role="alert"
              className="mb-4 rounded-lg border border-destructive px-3 py-2 text-sm text-destructive"
            >
              {t("invalid")}
            </p>
          ) : null}
          {formError ? (
            <p
              role="alert"
              className="mb-4 rounded-lg border border-destructive px-3 py-2 text-sm text-destructive"
            >
              {formError}
            </p>
          ) : null}

          {token ? (
            <form action={acceptInvitation} className="flex flex-col gap-4">
              <input type="hidden" name="token" value={token} />
              <div className="flex flex-col gap-2">
                <Label htmlFor="password">{c.password}</Label>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  aria-invalid={passwordError ? true : undefined}
                  aria-describedby={passwordError ? "password-error" : "password-hint"}
                  className="h-11"
                />
                {passwordError ? (
                  <p id="password-error" className="text-sm text-destructive">
                    {passwordError}
                  </p>
                ) : (
                  <p id="password-hint" className="text-sm text-fg-muted">
                    {c.hint}
                  </p>
                )}
              </div>
              <Button
                type="submit"
                className="mt-2 h-11 w-full bg-cta text-[0.9375rem] font-semibold text-cta-foreground hover:bg-cta/90"
              >
                {t("submit")}
              </Button>
            </form>
          ) : null}
        </div>
      </div>
    </main>
  );
}
