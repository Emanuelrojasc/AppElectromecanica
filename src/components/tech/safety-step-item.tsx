"use client";

import { AlertTriangleIcon, CameraIcon, CheckIcon } from "lucide-react";
import { useLocale } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { WizardActions, WizardSafetyStep } from "./wizard-types";

const copy = defineCopy({
  es: {
    critical: "Crítico",
    evidenceRequired: "Requiere evidencia",
    takeEvidence: "Tomar evidencia",
    evidenceReady: "Evidencia lista",
    uploading: "Subiendo…",
    uploadFailed: "No pudimos subir la evidencia. Intente de nuevo.",
    confirm: "Confirmar",
    yes: "Sí",
    no: "No",
    answer: "Respuesta",
    save: "Guardar respuesta",
    answered: "Respondido",
    photoResponse: "Evidencia adjunta",
    confirmed: "Confirmado",
  },
  en: {
    critical: "Critical",
    evidenceRequired: "Evidence required",
    takeEvidence: "Take evidence",
    evidenceReady: "Evidence ready",
    uploading: "Uploading…",
    uploadFailed: "We could not upload the evidence. Try again.",
    confirm: "Confirm",
    yes: "Yes",
    no: "No",
    answer: "Answer",
    save: "Save answer",
    answered: "Answered",
    photoResponse: "Evidence attached",
    confirmed: "Confirmed",
  },
});

type SafetyStepItemProps = {
  orderId: string;
  step: WizardSafetyStep;
  editable: boolean;
  actions: Pick<WizardActions, "requestEvidenceUpload" | "recordSafetyResult">;
  onSaved: () => void;
};

/** Un paso de seguridad: instrucción, marca de crítico, evidencia por cámara y control según su tipo. */
export function SafetyStepItem({ orderId, step, editable, actions, onSaved }: SafetyStepItemProps) {
  const c = copy[resolveLocale(useLocale())];
  const ids = useId();
  const [evidencePath, setEvidencePath] = useState<string | undefined>();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setUploading(true);
    const signed = await actions.requestEvidenceUpload({ orderId, safetyStepId: step.id });
    if (!signed.ok) {
      setUploading(false);
      setError(signed.error.message);
      return;
    }
    const { error: uploadError } = await getSupabaseBrowserClient()
      .storage.from("order-photos")
      .uploadToSignedUrl(signed.data.path, signed.data.token, file, {
        contentType: file.type || "image/jpeg",
      });
    setUploading(false);
    if (uploadError) {
      setError(c.uploadFailed);
      return;
    }
    setEvidencePath(signed.data.path);
  };

  const submit = (response: string) =>
    startTransition(async () => {
      setError(null);
      const result = await actions.recordSafetyResult({
        orderId,
        safetyStepId: step.id,
        response,
        evidencePath,
      });
      if (!result.ok) {
        setError(
          result.error.fields?.evidence ?? result.error.fields?.response ?? result.error.message,
        );
        return;
      }
      onSaved();
    });

  const busy = pending || uploading;
  const errorId = `${ids}-error`;

  return (
    <li className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold tabular-nums text-fg-muted">{step.position}.</span>
        {step.isCritical ? (
          <Badge variant="destructive">
            <AlertTriangleIcon aria-hidden="true" />
            {c.critical}
          </Badge>
        ) : null}
        {step.requiresEvidence ? <Badge variant="outline">{c.evidenceRequired}</Badge> : null}
      </div>
      <p className="text-base text-fg">{step.instruction}</p>

      {step.response !== null ? (
        <p className="flex items-center gap-2 text-sm font-semibold text-success-fg">
          <CheckIcon aria-hidden="true" className="size-4" />
          {c.answered}: {step.response}
        </p>
      ) : editable ? (
        <div className="flex flex-col gap-3">
          {step.requiresEvidence || step.responseType === "photo" ? (
            <div className="flex flex-wrap items-center gap-3">
              <Label
                htmlFor={`${ids}-evidence`}
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold"
              >
                <CameraIcon aria-hidden="true" className="size-4" />
                {c.takeEvidence}
              </Label>
              <input
                id={`${ids}-evidence`}
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                disabled={busy}
                onChange={(event) => void upload(event.target.files?.[0])}
              />
              {uploading ? <span className="text-sm text-fg-muted">{c.uploading}</span> : null}
              {evidencePath ? (
                <span className="text-sm font-semibold text-success-fg">{c.evidenceReady}</span>
              ) : null}
            </div>
          ) : null}

          {step.responseType === "yes_no" ? (
            <div className="flex gap-3">
              <Button
                type="button"
                variant="outline"
                className="h-11 px-6"
                disabled={busy}
                onClick={() => submit(c.yes)}
              >
                {c.yes}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-11 px-6"
                disabled={busy}
                onClick={() => submit(c.no)}
              >
                {c.no}
              </Button>
            </div>
          ) : step.responseType === "text" ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${ids}-text`}>{c.answer}</Label>
              <Textarea
                id={`${ids}-text`}
                value={text}
                onChange={(event) => setText(event.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
              />
              <Button
                type="button"
                className="h-11 w-fit px-6"
                disabled={busy}
                onClick={() => submit(text)}
              >
                {c.save}
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="h-11 w-fit px-6"
              disabled={busy}
              onClick={() => submit(step.responseType === "photo" ? c.photoResponse : c.confirmed)}
            >
              {c.confirm}
            </Button>
          )}
          {error ? (
            <p id={errorId} role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
