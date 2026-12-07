"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Result } from "@/lib/result";

export type EditorStep = {
  controlPointId: string;
  instruction: string;
  isRequired: boolean;
  requiresPhoto: boolean;
};

export type StepEditorLabels = {
  title: string;
  step: string;
  controlPoint: string;
  instruction: string;
  required: string;
  photo: string;
  up: string;
  down: string;
  remove: string;
  add: string;
  save: string;
  saved: string;
  empty: string;
  readOnly: string;
};

type StepEditorProps = {
  steps: EditorStep[];
  controlPoints: { id: string; label: string }[];
  /** false = versión activa o retirada: todo deshabilitado. */
  editable: boolean;
  labels: StepEditorLabels;
  action: (steps: EditorStep[]) => Promise<Result<unknown>>;
};

/** Editor de pasos de una plantilla en borrador. Reordena con "Subir"/"Bajar" (sin arrastrar). */
export function StepEditor({
  steps: initial,
  controlPoints,
  editable,
  labels,
  action,
}: StepEditorProps) {
  const [steps, setSteps] = useState<EditorStep[]>(initial);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const update = (index: number, patch: Partial<EditorStep>) =>
    setSteps((current) => current.map((step, i) => (i === index ? { ...step, ...patch } : step)));
  const move = (index: number, delta: -1 | 1) =>
    setSteps((current) => {
      const next = [...current];
      const [step] = next.splice(index, 1);
      if (step) next.splice(index + delta, 0, step);
      return next;
    });
  const add = () =>
    setSteps((current) => [
      ...current,
      {
        controlPointId: controlPoints[0]?.id ?? "",
        instruction: "",
        isRequired: true,
        requiresPhoto: false,
      },
    ]);
  const save = () =>
    startTransition(async () => {
      setMessage(null);
      const result = await action(steps);
      setMessage(
        result.ok
          ? { ok: true, text: labels.saved }
          : {
              ok: false,
              text: Object.values(result.error.fields ?? {})[0] ?? result.error.message,
            },
      );
    });

  return (
    <section aria-labelledby="steps-heading" className="flex max-w-3xl flex-col gap-4">
      <h2 id="steps-heading" className="text-lg font-bold text-fg">
        {labels.title}
      </h2>
      {!editable ? <p className="text-sm text-fg-muted">{labels.readOnly}</p> : null}
      <fieldset disabled={!editable || pending} className="flex flex-col gap-3">
        {steps.length === 0 ? <p className="text-sm text-fg-muted">{labels.empty}</p> : null}
        <ol className="flex flex-col gap-3">
          {steps.map((step, index) => {
            const id = `step-${index}`;
            const name = `${labels.step} ${index + 1}`;
            return (
              <li
                key={id}
                aria-label={name}
                className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4"
              >
                <p className="text-sm font-semibold text-fg">{name}</p>
                <div className="flex flex-col gap-2">
                  <Label htmlFor={`${id}-point`}>{labels.controlPoint}</Label>
                  <select
                    id={`${id}-point`}
                    value={step.controlPointId}
                    onChange={(event) => update(index, { controlPointId: event.target.value })}
                    className="h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg"
                  >
                    {controlPoints.map((point) => (
                      <option key={point.id} value={point.id}>
                        {point.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor={`${id}-instruction`}>{labels.instruction}</Label>
                  <Textarea
                    id={`${id}-instruction`}
                    value={step.instruction}
                    onChange={(event) => update(index, { instruction: event.target.value })}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  {(["isRequired", "requiresPhoto"] as const).map((flag) => (
                    <div key={flag} className="flex min-h-11 items-center gap-2">
                      <input
                        id={`${id}-${flag}`}
                        type="checkbox"
                        checked={step[flag]}
                        onChange={(event) => update(index, { [flag]: event.target.checked })}
                        className="size-4 accent-primary"
                      />
                      <Label htmlFor={`${id}-${flag}`} className="font-normal">
                        {flag === "isRequired" ? labels.required : labels.photo}
                      </Label>
                    </div>
                  ))}
                  <div className="ml-auto flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11"
                      disabled={index === 0}
                      aria-label={`${labels.up}: ${name}`}
                      onClick={() => move(index, -1)}
                    >
                      {labels.up}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11"
                      disabled={index === steps.length - 1}
                      aria-label={`${labels.down}: ${name}`}
                      onClick={() => move(index, 1)}
                    >
                      {labels.down}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11"
                      aria-label={`${labels.remove}: ${name}`}
                      onClick={() => setSteps((current) => current.filter((_, i) => i !== index))}
                    >
                      {labels.remove}
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        <div className="flex flex-wrap items-center gap-4">
          <Button type="button" variant="outline" className="h-11" onClick={add}>
            {labels.add}
          </Button>
          <Button
            type="button"
            className="h-11 bg-cta px-6 text-cta-foreground hover:bg-cta/90"
            onClick={save}
          >
            {labels.save}
          </Button>
        </div>
      </fieldset>
      {message ? (
        <p
          role={message.ok ? "status" : "alert"}
          className={message.ok ? "text-sm text-success" : "text-sm text-destructive"}
        >
          {message.text}
        </p>
      ) : null}
    </section>
  );
}
