"use client";

import { CheckCircle2Icon } from "lucide-react";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { type Draft, loadDraft } from "@/lib/tech/draft";
import { ChecklistField } from "./checklist-field";
import type { WizardActions, WizardEquipment } from "./wizard-types";

const copy = defineCopy({
  es: {
    equipment: "Equipos de la orden",
    completed: "Completado",
    notInProgress: "Inicie el trabajo para registrar mediciones.",
    empty: "Este equipo no tiene pasos de checklist.",
  },
  en: {
    equipment: "Order equipment",
    completed: "Completed",
    notInProgress: "Start the work to record measurements.",
    empty: "This equipment has no checklist steps.",
  },
});

type ChecklistStepProps = {
  orderId: string;
  status: string;
  equipment: WizardEquipment[];
  recordResult: WizardActions["recordResult"];
};

/** Checklist de un equipo a la vez; un equipo queda "Completado" con todos sus obligatorios respondidos. */
export function ChecklistStep({ orderId, status, equipment, recordResult }: ChecklistStepProps) {
  const c = copy[resolveLocale(useLocale())];
  const [selected, setSelected] = useState(equipment[0]?.id ?? "");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [answered, setAnswered] = useState(
    () =>
      new Set(
        equipment
          .flatMap((e) => e.steps)
          .filter((s) => s.raw !== null)
          .map((s) => s.id),
      ),
  );
  const editable = status === "in_progress";

  useEffect(() => {
    loadDraft(orderId)
      .then((value) => setDraft(value ?? {}))
      .catch(() => setDraft({}));
  }, [orderId]);

  const isComplete = (item: WizardEquipment) =>
    item.steps
      .filter((step) => step.isRequired && step.dataType !== "photo")
      .every((step) => answered.has(step.id));
  const current = equipment.find((item) => item.id === selected) ?? equipment[0];

  return (
    <div className="flex flex-col gap-4">
      {!editable ? <p className="text-sm text-warning-fg">{c.notInProgress}</p> : null}

      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">{c.equipment}</legend>
        {equipment.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === current?.id}
            onClick={() => setSelected(item.id)}
            className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 text-sm font-semibold transition-colors duration-150 ${
              item.id === current?.id
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-fg hover:bg-background"
            }`}
          >
            {item.label}
            {isComplete(item) ? (
              <span className="inline-flex items-center gap-1 text-xs">
                <CheckCircle2Icon aria-hidden="true" className="size-4" />
                {c.completed}
              </span>
            ) : null}
          </button>
        ))}
      </fieldset>

      {!current || current.steps.length === 0 ? (
        <p className="rounded-lg border border-border p-4 text-sm text-fg-muted">{c.empty}</p>
      ) : draft === null ? null : (
        <ol key={current.id} className="flex flex-col gap-3">
          {current.steps.map((step) => {
            const local = draft[`result:${step.id}`];
            const initial =
              step.raw ?? (typeof local === "string" || typeof local === "boolean" ? local : null);
            return (
              <ChecklistField
                key={step.id}
                orderId={orderId}
                step={step}
                initial={initial}
                editable={editable}
                recordResult={recordResult}
                onSaved={(id) => setAnswered((prev) => new Set(prev).add(id))}
              />
            );
          })}
        </ol>
      )}
    </div>
  );
}
