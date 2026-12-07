"use client";

import { useQuery } from "@tanstack/react-query";
import { CheckCircle2Icon, CircleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { clearDraft, listQueuedPhotos } from "@/lib/tech/draft";
import type { WizardActions, WizardData } from "./wizard-types";

const copy = defineCopy({
  es: {
    lead: "Revise lo pendiente antes de finalizar.",
    safety: "Seguridad respondida",
    missingResults: "Obligatorios sin resultado",
    missingPhotos: "Pasos con foto requerida sin foto",
    queued: "Fotos en cola sin enviar",
    pending: "Faltan pasos obligatorios.",
    finish: "Finalizar trabajo",
    finished: "Trabajo finalizado.",
    reception: "Ir a recepción",
    notStarted: "Inicie el trabajo para poder finalizarlo.",
    error: "No pudimos revisar los pendientes.",
    retry: "Reintentar",
  },
  en: {
    lead: "Review what is pending before finishing.",
    safety: "Safety answered",
    missingResults: "Required steps without a result",
    missingPhotos: "Steps missing a required photo",
    queued: "Queued photos not sent",
    pending: "Required steps are missing.",
    finish: "Finish work",
    finished: "Work finished.",
    reception: "Go to acceptance",
    notStarted: "Start the work to be able to finish it.",
    error: "We could not check what is pending.",
    retry: "Try again",
  },
});

const linkClass =
  "inline-flex h-11 w-fit items-center rounded-lg bg-cta px-6 text-sm font-semibold text-cta-foreground hover:bg-cta/90";

type CloseStepProps = {
  data: WizardData;
  actions: Pick<WizardActions, "closeReadiness" | "completeOrder">;
};

/** Paso Cierre: resume lo pendiente y finaliza la orden; después enlaza a la recepción con firma. */
export function CloseStep({ data, actions }: CloseStepProps) {
  const c = copy[resolveLocale(useLocale())];
  const orderId = data.order.id;
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const status = finished ? "completed" : data.order.status;

  const readiness = useQuery({
    queryKey: ["close-readiness", orderId],
    queryFn: async () => {
      const result = await actions.closeReadiness({ orderId });
      if (!result.ok) throw new Error(result.error.code);
      return result.data;
    },
    enabled: status === "in_progress",
  });
  const queued = useQuery({
    queryKey: ["queued-photos", orderId],
    queryFn: async () =>
      (await listQueuedPhotos().catch(() => [])).filter((photo) => photo.orderId === orderId)
        .length,
  });

  const safetyAnswered = data.safety.filter((step) => step.response !== null).length;
  const counts = readiness.data
    ? [
        { label: c.missingResults, value: readiness.data.missingResults },
        { label: c.missingPhotos, value: readiness.data.missingPhotos },
        { label: c.queued, value: queued.data ?? 0 },
      ]
    : [];
  const blocked = counts.some((item) => item.value > 0);

  const finish = () =>
    startTransition(async () => {
      const result = await actions.completeOrder({ orderId });
      if (!result.ok) {
        setError(result.error.message);
        void readiness.refetch();
        return;
      }
      setError(null);
      setFinished(true);
      await clearDraft(orderId).catch(() => undefined);
    });

  if (status === "completed") {
    return (
      <div className="flex flex-col gap-4">
        <p className="flex items-center gap-2 text-base font-semibold text-success-fg">
          <CheckCircle2Icon aria-hidden="true" className="size-5" />
          {c.finished}
        </p>
        <Link href={`/tech/orders/${orderId}/sign`} className={linkClass}>
          {c.reception}
        </Link>
      </div>
    );
  }
  if (status !== "in_progress") {
    return <p className="text-sm text-warning-fg">{c.notStarted}</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-base text-fg-muted">{c.lead}</p>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-2 rounded-lg border border-border p-4">
          <dt className="text-sm text-fg-muted">{c.safety}</dt>
          <dd className="text-2xl font-bold tabular-nums text-fg">
            {safetyAnswered} / {data.safety.length}
          </dd>
        </div>
        {readiness.isPending ? (
          <Skeleton className="h-24 rounded-lg" />
        ) : (
          counts.map((item) => (
            <div
              key={item.label}
              className="flex flex-col gap-2 rounded-lg border border-border p-4"
            >
              <dt className="text-sm text-fg-muted">{item.label}</dt>
              <dd
                className={`text-2xl font-bold tabular-nums ${item.value > 0 ? "text-destructive" : "text-fg"}`}
              >
                {item.value}
              </dd>
            </div>
          ))
        )}
      </dl>

      {readiness.isError ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-destructive">{c.error}</p>
          <Button
            type="button"
            variant="outline"
            className="h-11 px-4"
            onClick={() => void readiness.refetch()}
          >
            {c.retry}
          </Button>
        </div>
      ) : null}

      {blocked ? (
        <p className="flex items-center gap-2 text-sm font-semibold text-destructive">
          <CircleAlertIcon aria-hidden="true" className="size-4" />
          {c.pending}
        </p>
      ) : null}
      <Button
        type="button"
        className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
        disabled={pending || !readiness.data || blocked}
        onClick={finish}
      >
        {c.finish}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
