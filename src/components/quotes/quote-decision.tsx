"use client";

import { CheckIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import type { Result } from "@/lib/result";

const copy = defineCopy({
  es: {
    title: "Su decisión",
    comment: "Comentario",
    hint: "Obligatorio para rechazar.",
    approve: "Aprobar",
    reject: "Rechazar",
  },
  en: {
    title: "Your decision",
    comment: "Comment",
    hint: "Required to reject.",
    approve: "Approve",
    reject: "Reject",
  },
});

type Decision = "approved" | "rejected";

type QuoteDecisionProps = {
  quoteId: string;
  decideQuote: (
    quoteId: string,
    decision: Decision,
    comment: string,
  ) => Promise<Result<{ status: Decision }>>;
};

/** Aprobar o rechazar la cotización desde el portal; rechazar exige comentario. */
export function QuoteDecision({ quoteId, decideQuote }: QuoteDecisionProps) {
  const c = copy[resolveLocale(useLocale())];
  const router = useRouter();
  const [comment, setComment] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const decide = (decision: Decision) =>
    startTransition(async () => {
      const result = await decideQuote(quoteId, decision, comment);
      if (!result.ok) {
        setFieldError(result.error.fields?.comment ?? null);
        setError(result.error.fields?.comment ? null : result.error.message);
        return;
      }
      setFieldError(null);
      setError(null);
      router.refresh();
    });

  return (
    <section
      aria-labelledby="decision-title"
      className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-6"
    >
      <h2 id="decision-title" className="text-lg font-bold text-fg">
        {c.title}
      </h2>
      <div className="flex flex-col gap-2">
        <Label htmlFor="decision-comment">{c.comment}</Label>
        <Textarea
          id="decision-comment"
          value={comment}
          maxLength={2000}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? "decision-hint decision-error" : "decision-hint"}
          onChange={(event) => setComment(event.target.value)}
        />
        <p id="decision-hint" className="text-sm text-fg-muted">
          {c.hint}
        </p>
        {fieldError ? (
          <p id="decision-error" className="text-sm text-destructive">
            {fieldError}
          </p>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          className="h-11 bg-cta px-6 text-cta-foreground hover:bg-cta/90"
          disabled={pending}
          onClick={() => decide("approved")}
        >
          <CheckIcon aria-hidden="true" />
          {c.approve}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 px-6"
          disabled={pending}
          onClick={() => decide("rejected")}
        >
          <XIcon aria-hidden="true" />
          {c.reject}
        </Button>
      </div>
    </section>
  );
}
