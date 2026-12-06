import { getTranslations } from "next-intl/server";
import { updatePassword } from "@/app/(auth)/actions";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const t = await getTranslations("auth.reset");
  const tErrors = await getTranslations("errors");
  const { error } = await searchParams;

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const passwordError = error === "short" ? t("short") : undefined;
  const confirmError = error === "mismatch" ? t("mismatch") : undefined;
  const formError = error === "failed" ? tErrors("INTERNAL") : undefined;

  return (
    <main id="main" className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo size={48} priority />
        </div>
        <div className="rounded-lg border border-border bg-surface p-6">
          <h1 className="mb-6 text-2xl font-bold tracking-[-0.025em] text-fg">{t("title")}</h1>

          {!user ? (
            <div className="flex flex-col gap-4">
              <p
                role="alert"
                className="rounded-lg border border-destructive px-3 py-2 text-sm text-destructive"
              >
                {t("linkInvalid")}
              </p>
              <a
                href="/forgot-password"
                className="inline-flex min-h-11 items-center justify-center text-sm text-link underline-offset-4 hover:underline"
              >
                {t("requestNew")}
              </a>
            </div>
          ) : (
            <form action={updatePassword} className="flex flex-col gap-4" noValidate>
              {formError ? (
                <p
                  role="alert"
                  className="rounded-lg border border-destructive px-3 py-2 text-sm text-destructive"
                >
                  {formError}
                </p>
              ) : null}
              <div className="flex flex-col gap-2">
                <Label htmlFor="password">{t("password")}</Label>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  aria-invalid={passwordError ? true : undefined}
                  aria-describedby={passwordError ? "password-error" : undefined}
                  className="h-11"
                />
                {passwordError ? (
                  <p id="password-error" className="text-sm text-destructive">
                    {passwordError}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="confirm">{t("confirm")}</Label>
                <Input
                  id="confirm"
                  name="confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  aria-invalid={confirmError ? true : undefined}
                  aria-describedby={confirmError ? "confirm-error" : undefined}
                  className="h-11"
                />
                {confirmError ? (
                  <p id="confirm-error" className="text-sm text-destructive">
                    {confirmError}
                  </p>
                ) : null}
              </div>
              <Button
                type="submit"
                className="mt-2 h-11 w-full bg-cta text-[0.9375rem] font-semibold text-cta-foreground hover:bg-cta/90"
              >
                {t("submit")}
              </Button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
