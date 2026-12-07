"use client";

import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { resolveLocale } from "@/i18n/locale";
import { loadDraft } from "@/lib/tech/draft";
import { flushPhotoQueue } from "@/lib/tech/photo-upload";
import { wizardCopy } from "@/lib/tech/wizard-copy";
import { ActivitiesStep } from "./activities-step";
import { ChecklistStep } from "./checklist-step";
import { CloseStep } from "./close-step";
import { PartsStep } from "./parts-step";
import { PhotoCapture } from "./photo-capture";
import { SafetyChecklist } from "./safety-checklist";
import { StopWorkDialog } from "./stop-work-dialog";
import type { WizardActions, WizardData } from "./wizard-types";

const STEPS = ["safety", "checklist", "photos", "activities", "parts", "closing"] as const;

/** true cuando el navegador informa que no hay red; se actualiza con los eventos online/offline. */
function useOffline(): boolean {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  return offline;
}

/** Wizard del técnico en campo: seis pasos con progreso, aviso sin conexión y borrador local. */
type TechWizardProps = { data: WizardData; actions: WizardActions };

export function TechWizard({ data, actions }: TechWizardProps) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <WizardBody data={data} actions={actions} />
    </QueryClientProvider>
  );
}

function WizardBody({ data, actions }: TechWizardProps) {
  const copy = wizardCopy[resolveLocale(useLocale())];
  const offline = useOffline();
  const [index, setIndex] = useState(0);
  const [recovered, setRecovered] = useState(false);
  const queryClient = useQueryClient();
  const orderId = data.order.id;

  // Reintenta la cola de fotos al montar y cada vez que vuelve la red.
  useEffect(() => {
    const flush = () => {
      flushPhotoQueue(orderId, actions)
        .then((saved) => {
          if (saved > 0) void queryClient.invalidateQueries({ queryKey: ["photos", orderId] });
        })
        .catch(() => {
          // IndexedDB no disponible: no hay cola que reintentar.
        });
    };
    flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, [orderId, actions, queryClient]);

  useEffect(() => {
    let active = true;
    loadDraft(data.order.id)
      .then((draft) => {
        if (active && draft && Object.keys(draft).length > 0) setRecovered(true);
      })
      .catch(() => {
        // IndexedDB no disponible (navegación privada): el wizard funciona sin borrador.
      });
    return () => {
      active = false;
    };
  }, [data.order.id]);

  const key = STEPS[index] ?? "safety";
  const progress = Math.round(((index + 1) / STEPS.length) * 100);
  const progressLabel = copy.progress
    .replace("{current}", String(index + 1))
    .replace("{total}", String(STEPS.length));

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tabular-nums tracking-[-0.025em] text-fg">
            {data.order.number}
          </h1>
          <Badge variant="outline">{data.order.statusLabel}</Badge>
        </div>
        {data.order.place ? <p className="text-sm text-fg-muted">{data.order.place}</p> : null}
        <StopWorkDialog orderId={data.order.id} status={data.order.status} actions={actions} />
      </header>

      {offline ? (
        <p
          role="status"
          className="rounded-lg border border-border bg-surface p-4 text-sm text-warning-fg"
        >
          {copy.offline}
        </p>
      ) : null}
      {recovered ? (
        <p role="status" className="rounded-lg border border-border bg-surface p-4 text-sm text-fg">
          {copy.recovered}
        </p>
      ) : null}

      <nav aria-label={progressLabel}>
        <p className="mb-2 text-xs font-semibold tracking-[0.24em] text-fg-muted uppercase">
          {progressLabel}
        </p>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          className="h-2 w-full overflow-hidden rounded-full bg-border"
        >
          <div
            className="h-full origin-left rounded-full bg-accent transition-transform duration-150 motion-reduce:transition-none"
            style={{ transform: `scaleX(${progress / 100})` }}
          />
        </div>
        <ol className="mt-3 flex gap-2 overflow-x-auto">
          {STEPS.map((step, i) => (
            <li key={step}>
              <button
                type="button"
                aria-current={i === index ? "step" : undefined}
                onClick={() => setIndex(i)}
                className={`inline-flex h-11 items-center rounded-lg px-4 text-sm font-semibold whitespace-nowrap transition-colors duration-150 ${
                  i === index
                    ? "bg-primary text-primary-foreground"
                    : "text-fg-muted hover:bg-background"
                }`}
              >
                {copy.steps[step]}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <section
        aria-labelledby="wizard-step-title"
        className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-6"
      >
        <h2 id="wizard-step-title" className="text-lg font-bold text-fg">
          {copy.steps[key]}
        </h2>
        {key === "closing" ? (
          <CloseStep data={data} actions={actions} />
        ) : key === "parts" ? (
          <PartsStep
            orderId={data.order.id}
            status={data.order.status}
            parts={data.parts}
            actions={actions}
          />
        ) : key === "activities" ? (
          <ActivitiesStep
            orderId={data.order.id}
            status={data.order.status}
            activities={data.activities}
            generalNotes={data.order.generalNotes}
            actions={actions}
          />
        ) : key === "photos" ? (
          <PhotoCapture
            orderId={data.order.id}
            status={data.order.status}
            equipment={data.equipment}
            actions={actions}
          />
        ) : key === "checklist" ? (
          <ChecklistStep
            orderId={data.order.id}
            status={data.order.status}
            equipment={data.equipment}
            recordResult={actions.recordResult}
          />
        ) : (
          <SafetyChecklist
            orderId={data.order.id}
            status={data.order.status}
            steps={data.safety}
            actions={actions}
          />
        )}
      </section>

      <div className="flex justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          className="h-11 px-6"
          disabled={index === 0}
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
        >
          {copy.previous}
        </Button>
        <Button
          type="button"
          className="h-11 bg-cta px-6 text-cta-foreground hover:bg-cta/90"
          disabled={index === STEPS.length - 1}
          onClick={() => setIndex((i) => Math.min(STEPS.length - 1, i + 1))}
        >
          {copy.next}
        </Button>
      </div>
    </div>
  );
}
