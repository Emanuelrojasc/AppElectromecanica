"use client";

import { useTranslations } from "next-intl";
import { use, useActionState } from "react";
import { type ResetRequestState, requestPasswordReset } from "@/app/(auth)/actions";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  const t = useTranslations("auth.forgot");
  const params = use(searchParams);
  const [state, formAction, pending] = useActionState<ResetRequestState, FormData>(
    requestPasswordReset,
    null,
  );

  const sent = state?.ok ? state.data.message : undefined;
  const emailError = state && !state.ok ? state.error.fields?.email : undefined;
  const linkInvalid = params.error === "link_invalid" && !state;

  return (
    <main id="main" className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo size={48} priority />
        </div>
        <div className="rounded-lg border border-border bg-surface p-6">
          <h1 className="mb-2 text-2xl font-bold tracking-[-0.025em] text-fg">{t("title")}</h1>
          <p className="mb-6 text-sm text-fg-muted">{t("description")}</p>

          {linkInvalid ? (
            <p
              role="alert"
              className="mb-4 rounded-lg border border-destructive px-3 py-2 text-sm text-destructive"
            >
              {t("linkInvalid")}
            </p>
          ) : null}

          {sent ? (
            <p
              role="status"
              className="mb-4 rounded-lg border border-border px-3 py-2 text-sm text-success"
            >
              {sent}
            </p>
          ) : null}

          <form action={formAction} className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">{t("email")}</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                required
                aria-invalid={emailError ? true : undefined}
                aria-describedby={emailError ? "email-error" : undefined}
                className="h-11"
              />
              {emailError ? (
                <p id="email-error" className="text-sm text-destructive">
                  {emailError}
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
              href="/login"
              className="inline-flex min-h-11 items-center justify-center text-sm text-link underline-offset-4 hover:underline"
            >
              {t("backToLogin")}
            </a>
          </form>
        </div>
      </div>
    </main>
  );
}
