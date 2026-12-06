import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/brand/logo";
import { Wordmark } from "@/components/brand/wordmark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// Pantalla visual de ingreso. La acción de inicio de sesión se conecta en E2-T4.
export default async function LoginPage() {
  const t = await getTranslations("auth.login");

  return (
    <main id="main" className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-4 text-center">
          <Logo size={64} priority />
          <Wordmark orientation="vertical" />
          <p className="text-sm text-fg-muted">{t("tagline")}</p>
        </div>

        <div className="rounded-lg border border-border bg-surface p-6">
          <h1 className="mb-6 text-2xl font-bold tracking-[-0.025em] text-fg">{t("title")}</h1>
          <form className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">{t("email")}</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                required
                className="h-11"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="password">{t("password")}</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                className="h-11"
              />
            </div>
            <Button
              type="submit"
              className="mt-2 h-11 w-full bg-cta text-[0.9375rem] font-semibold text-cta-foreground hover:bg-cta/90"
            >
              {t("submit")}
            </Button>
            <a
              href="/forgot-password"
              className="inline-flex min-h-11 items-center justify-center text-sm text-link underline-offset-4 hover:underline"
            >
              {t("forgot")}
            </a>
          </form>
        </div>
      </div>
    </main>
  );
}
