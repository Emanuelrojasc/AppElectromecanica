"use client";

import { useTranslations } from "next-intl";
import { use, useActionState } from "react";
import { Logo } from "@/components/brand/logo";
import { Wordmark } from "@/components/brand/wordmark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type SignInState, signIn } from "./actions";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  const t = useTranslations("auth.login");
  const params = use(searchParams);
  const next = typeof params.next === "string" ? params.next : "";
  const [state, formAction, pending] = useActionState<SignInState, FormData>(signIn, null);

  const fields = state && !state.ok ? state.error.fields : undefined;
  const formError = state && !state.ok && !fields ? state.error.message : undefined;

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
          <form action={formAction} className="flex flex-col gap-4" noValidate>
            <input type="hidden" name="next" value={next} />
            {formError ? (
              <p
                role="alert"
                className="rounded-lg border border-destructive px-3 py-2 text-sm text-destructive"
              >
                {formError}
              </p>
            ) : null}
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">{t("email")}</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                required
                aria-invalid={fields?.email ? true : undefined}
                aria-describedby={fields?.email ? "email-error" : undefined}
                className="h-11"
              />
              {fields?.email ? (
                <p id="email-error" className="text-sm text-destructive">
                  {fields.email}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="password">{t("password")}</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                aria-invalid={fields?.password ? true : undefined}
                aria-describedby={fields?.password ? "password-error" : undefined}
                className="h-11"
              />
              {fields?.password ? (
                <p id="password-error" className="text-sm text-destructive">
                  {fields.password}
                </p>
              ) : null}
            </div>
            <Button
              type="submit"
              disabled={pending}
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
