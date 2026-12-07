"use client";

import { useLocale } from "next-intl";
import { Button } from "@/components/ui/button";
import { defineCopy, resolveLocale } from "@/i18n/locale";

const copy = defineCopy({
  es: {
    eyebrow: "ERROR",
    title: "Algo salió mal.",
    body: "Intente de nuevo. Si el problema continúa, contacte a su administrador.",
    reference: "Código de referencia:",
    retry: "Reintentar",
  },
  en: {
    eyebrow: "ERROR",
    title: "Something went wrong.",
    body: "Try again. If the problem continues, contact your administrator.",
    reference: "Reference code:",
    retry: "Retry",
  },
});

/** Solo el digest (identificador del log del servidor); nunca el mensaje técnico del error. */
function digestOf(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("digest" in error)) return undefined;
  return typeof error.digest === "string" && error.digest ? error.digest : undefined;
}

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const c = copy[resolveLocale(useLocale())];
  const digest = digestOf(error);

  return (
    <main
      id="main"
      className="mx-auto flex min-h-[60dvh] max-w-prose flex-col justify-center gap-3 px-4 py-12"
    >
      <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
      <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
      <p className="text-base text-fg-muted">{c.body}</p>
      {digest && (
        <p className="text-sm text-fg-muted">
          {c.reference} <span className="font-mono tabular-nums">{digest}</span>
        </p>
      )}
      <Button type="button" onClick={() => retry()} className="h-11 self-start">
        {c.retry}
      </Button>
    </main>
  );
}
