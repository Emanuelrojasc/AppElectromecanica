"use client";

import { AlertTriangleIcon, CameraIcon, CheckIcon } from "lucide-react";
import { useLocale } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { saveDraft } from "@/lib/tech/draft";
import { evaluateRange, rangeMessage } from "@/lib/tech/range";
import type { WizardActions, WizardChecklistStep } from "./wizard-types";

const copy = defineCopy({
  es: {
    required: "Obligatorio",
    requiresPhoto: "Requiere foto: tómela en el paso Fotos.",
    yes: "Sí",
    no: "No",
    choose: "Elija una opción",
    saved: "Guardado",
    photoOnly: "Este paso se responde con una foto en el paso Fotos.",
  },
  en: {
    required: "Required",
    requiresPhoto: "Photo required: take it in the Photos step.",
    yes: "Yes",
    no: "No",
    choose: "Choose an option",
    saved: "Saved",
    photoOnly: "This step is answered with a photo in the Photos step.",
  },
});

type ChecklistFieldProps = {
  orderId: string;
  step: WizardChecklistStep;
  initial: string | boolean | null;
  editable: boolean;
  recordResult: WizardActions["recordResult"];
  onSaved: (stepId: string) => void;
};

/** Un paso del checklist: control según el tipo, rango en vivo, borrador local y envío al salir del campo. */
export function ChecklistField({
  orderId,
  step,
  initial,
  editable,
  recordResult,
  onSaved,
}: ChecklistFieldProps) {
  const locale = resolveLocale(useLocale());
  const c = copy[locale];
  const id = useId();
  const [value, setValue] = useState<string | boolean | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(step.raw !== null);
  const [pending, startTransition] = useTransition();

  const range =
    step.dataType === "number"
      ? evaluateRange(typeof value === "string" ? value : "", step.min, step.max)
      : "ok";
  const liveMessage = rangeMessage(range, step.min, step.max, step.unit, locale);

  const change = (next: string | boolean) => {
    setValue(next);
    setSaved(false);
    void saveDraft(orderId, { [`result:${step.id}`]: next }).catch(() => {});
  };

  const submit = (next: string | boolean | null = value) => {
    if (next === null || (typeof next === "string" && next.trim() === "")) return;
    if (step.dataType === "number" && range === "invalid") return;
    startTransition(async () => {
      const result = await recordResult({ orderId, stepId: step.id, value: next });
      if (!result.ok) {
        setError(result.error.fields?.value ?? result.error.message);
        return;
      }
      setError(null);
      setSaved(true);
      onSaved(step.id);
    });
  };

  const message = error ?? (liveMessage || null);
  const messageId = `${id}-message`;
  const describedBy = message ? messageId : undefined;
  const label = `${step.position}. ${step.name}${step.unit ? ` (${step.unit})` : ""}`;

  return (
    <li className="flex flex-col gap-2 rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor={`${id}-input`} className="text-sm font-semibold text-fg">
          {label}
        </Label>
        {step.isRequired ? <Badge variant="outline">{c.required}</Badge> : null}
        {saved ? (
          <span className="flex items-center gap-1 text-xs font-semibold text-success-fg">
            <CheckIcon aria-hidden="true" className="size-3" />
            {c.saved}
          </span>
        ) : null}
      </div>
      <p className="text-sm text-fg-muted">{step.instruction}</p>

      {step.dataType === "number" || step.dataType === "text" ? (
        <Input
          id={`${id}-input`}
          inputMode={step.dataType === "number" ? "decimal" : undefined}
          className="h-11 max-w-xs tabular-nums"
          value={typeof value === "string" ? value : ""}
          disabled={!editable || pending}
          aria-invalid={
            range === "low" || range === "high" || range === "invalid" || error ? true : undefined
          }
          aria-describedby={describedBy}
          onChange={(event) => change(event.target.value)}
          onBlur={() => submit()}
        />
      ) : step.dataType === "boolean" ? (
        <div className="flex gap-3" id={`${id}-input`}>
          {[true, false].map((option) => (
            <Button
              key={String(option)}
              type="button"
              variant={value === option ? "default" : "outline"}
              aria-pressed={value === option}
              className="h-11 px-6"
              disabled={!editable || pending}
              onClick={() => {
                change(option);
                submit(option);
              }}
            >
              {option ? c.yes : c.no}
            </Button>
          ))}
        </div>
      ) : step.dataType === "option" ? (
        <select
          id={`${id}-input`}
          className="h-11 max-w-xs rounded-lg border border-border bg-surface px-3 text-sm text-fg"
          value={typeof value === "string" ? value : ""}
          disabled={!editable || pending}
          aria-describedby={describedBy}
          onChange={(event) => {
            change(event.target.value);
            submit(event.target.value);
          }}
        >
          <option value="">{c.choose}</option>
          {step.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : (
        <p className="text-sm text-fg-muted">{c.photoOnly}</p>
      )}

      {message ? (
        <p id={messageId} role="alert" className="flex items-center gap-2 text-sm text-destructive">
          <AlertTriangleIcon aria-hidden="true" className="size-4" />
          {message}
        </p>
      ) : null}
      {step.requiresPhoto && step.dataType !== "photo" ? (
        <p className="flex items-center gap-2 text-sm text-fg-muted">
          <CameraIcon aria-hidden="true" className="size-4" />
          {c.requiresPhoto}
        </p>
      ) : null}
    </li>
  );
}
