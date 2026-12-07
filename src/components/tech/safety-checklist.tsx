"use client";

import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { SafetyStepItem } from "./safety-step-item";
import type { WizardActions, WizardSafetyStep } from "./wizard-types";

const copy = defineCopy({
  es: {
    start: "Iniciar trabajo",
    pendingCritical: "Complete los pasos críticos de seguridad.",
    empty: "Esta orden no tiene pasos de seguridad.",
  },
  en: {
    start: "Start work",
    pendingCritical: "Complete the critical safety steps.",
    empty: "This order has no safety steps.",
  },
});

const EDITABLE = new Set(["scheduled", "in_progress"]);
const STARTABLE = new Set(["scheduled", "rejected"]);

type SafetyChecklistProps = {
  orderId: string;
  status: string;
  steps: WizardSafetyStep[];
  actions: Pick<WizardActions, "requestEvidenceUpload" | "recordSafetyResult" | "startWork">;
};

/** Seguridad previa: responder cada paso y, con todos los críticos respondidos, iniciar el trabajo. */
export function SafetyChecklist({ orderId, status, steps, actions }: SafetyChecklistProps) {
  const c = copy[resolveLocale(useLocale())];
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const missingCritical = steps.some((step) => step.isCritical && step.response === null);

  const start = () =>
    startTransition(async () => {
      setError(null);
      const result = await actions.startWork({ orderId });
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-4">
      {steps.length === 0 ? (
        <p className="rounded-lg border border-border p-4 text-sm text-fg-muted">{c.empty}</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {steps.map((step) => (
            <SafetyStepItem
              key={step.id}
              orderId={orderId}
              step={step}
              editable={EDITABLE.has(status)}
              actions={actions}
              onSaved={() => router.refresh()}
            />
          ))}
        </ol>
      )}

      {STARTABLE.has(status) ? (
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
            disabled={missingCritical || pending}
            aria-describedby={missingCritical ? "safety-pending-critical" : undefined}
            onClick={start}
          >
            {c.start}
          </Button>
          {missingCritical ? (
            <p id="safety-pending-critical" className="text-sm text-warning-fg">
              {c.pendingCritical}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
