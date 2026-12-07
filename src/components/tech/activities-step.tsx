"use client";

import { PlusIcon, Trash2Icon } from "lucide-react";
import { useLocale } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import type { WizardActions, WizardActivity } from "./wizard-types";

const copy = defineCopy({
  es: {
    list: "Actividades realizadas",
    empty: "Todavía no hay actividades registradas.",
    newActivity: "Nueva actividad",
    add: "Agregar actividad",
    remove: "Quitar",
    notes: "Observaciones generales",
    saveNotes: "Guardar observaciones",
    notesSaved: "Observaciones guardadas.",
    readOnly: "La orden no está en progreso: las actividades son de solo lectura.",
  },
  en: {
    list: "Activities performed",
    empty: "No activities have been recorded yet.",
    newActivity: "New activity",
    add: "Add activity",
    remove: "Remove",
    notes: "General notes",
    saveNotes: "Save notes",
    notesSaved: "Notes saved.",
    readOnly: "The order is not in progress: activities are read-only.",
  },
});

const EDITABLE = new Set(["in_progress", "stopped"]);

type ActivitiesStepProps = {
  orderId: string;
  status: string;
  activities: WizardActivity[];
  generalNotes: string;
  actions: Pick<WizardActions, "addActivity" | "removeActivity" | "saveGeneralNotes">;
};

/** Paso Actividades: lista de actividades realizadas y observaciones generales de la orden. */
export function ActivitiesStep({
  orderId,
  status,
  activities,
  generalNotes,
  actions,
}: ActivitiesStepProps) {
  const c = copy[resolveLocale(useLocale())];
  const ids = useId();
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState(generalNotes);
  const [error, setError] = useState<string | null>(null);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [notesSaved, setNotesSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const editable = EDITABLE.has(status);
  const errorId = `${ids}-error`;
  const notesErrorId = `${ids}-notes-error`;

  const add = () =>
    startTransition(async () => {
      const result = await actions.addActivity({ orderId, description });
      if (!result.ok) {
        setError(result.error.fields?.description ?? result.error.message);
        return;
      }
      setError(null);
      setDescription("");
    });

  const remove = (activityId: string) =>
    startTransition(async () => {
      const result = await actions.removeActivity({ orderId, activityId });
      setError(result.ok ? null : result.error.message);
    });

  const save = () =>
    startTransition(async () => {
      const result = await actions.saveGeneralNotes({ orderId, notes });
      setNotesSaved(result.ok);
      setNotesError(result.ok ? null : result.error.message);
    });

  return (
    <div className="flex flex-col gap-6">
      {!editable ? <p className="text-sm text-warning-fg">{c.readOnly}</p> : null}

      {activities.length === 0 ? (
        <p className="rounded-lg border border-border p-4 text-sm text-fg-muted">{c.empty}</p>
      ) : (
        <ul aria-label={c.list} className="flex flex-col gap-2">
          {activities.map((activity) => (
            <li
              key={activity.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-border p-4"
            >
              <span className="text-base text-fg">{activity.description}</span>
              {editable ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 px-4"
                  disabled={pending}
                  aria-label={`${c.remove}: ${activity.description}`}
                  onClick={() => remove(activity.id)}
                >
                  <Trash2Icon aria-hidden="true" />
                  {c.remove}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {editable ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${ids}-activity`}>{c.newActivity}</Label>
          <div className="flex flex-wrap gap-3">
            <Input
              id={`${ids}-activity`}
              value={description}
              maxLength={500}
              className="h-11 min-w-0 flex-1"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              onChange={(event) => setDescription(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  add();
                }
              }}
            />
            <Button type="button" className="h-11 px-6" disabled={pending} onClick={add}>
              <PlusIcon aria-hidden="true" />
              {c.add}
            </Button>
          </div>
          {error ? (
            <p id={errorId} role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${ids}-notes`}>{c.notes}</Label>
        <Textarea
          id={`${ids}-notes`}
          value={notes}
          maxLength={4000}
          disabled={!editable}
          aria-invalid={notesError ? true : undefined}
          aria-describedby={notesError ? notesErrorId : undefined}
          onChange={(event) => {
            setNotes(event.target.value);
            setNotesSaved(false);
          }}
        />
        {editable ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              className="h-11 w-fit px-6"
              disabled={pending}
              onClick={save}
            >
              {c.saveNotes}
            </Button>
            {notesSaved ? (
              <span role="status" className="text-sm font-semibold text-success-fg">
                {c.notesSaved}
              </span>
            ) : null}
          </div>
        ) : null}
        {notesError ? (
          <p id={notesErrorId} role="alert" className="text-sm text-destructive">
            {notesError}
          </p>
        ) : null}
      </div>
    </div>
  );
}
