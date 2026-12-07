"use client";

import { CheckCircle2Icon } from "lucide-react";
import { useLocale } from "next-intl";
import { useId, useState, useTransition } from "react";
import { SignaturePad } from "@/components/signature/signature-pad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import type { Result } from "@/lib/result";
import {
  type OnsiteReceptionInput,
  RECEPTION_MESSAGES,
  type ReceptionDecision,
  type RemoteReceptionInput,
  receptionDecisions,
} from "@/lib/validation/receptions";

const copy = defineCopy({
  es: {
    decision: "Decisión",
    decisions: {
      accepted: "Aceptado",
      accepted_with_notes: "Aceptado con observaciones",
      rejected: "Rechazado",
    },
    comment: "Observaciones",
    signerName: "Nombre de quien recibe",
    signature: "Firma",
    signatureReady: "Firma lista.",
    requestNext: "Solicitar el próximo mantenimiento preventivo",
    submit: "Registrar recepción",
    done: "Recepción registrada.",
    messages: RECEPTION_MESSAGES,
  },
  en: {
    decision: "Decision",
    decisions: {
      accepted: "Accepted",
      accepted_with_notes: "Accepted with notes",
      rejected: "Rejected",
    },
    comment: "Notes",
    signerName: "Name of the person receiving",
    signature: "Signature",
    signatureReady: "Signature ready.",
    requestNext: "Request the next preventive maintenance",
    submit: "Record acceptance",
    done: "Acceptance recorded.",
    messages: {
      comment: "Write your notes.",
      signature: "Sign to confirm the acceptance.",
      signerName: "Write the name of the person receiving.",
    },
  },
});

type Outcome = Promise<Result<{ status: "accepted" | "rejected" }>>;

type ReceptionFormProps = { orderId: string } & (
  | { mode: "remote"; submit: (input: RemoteReceptionInput) => Outcome }
  | { mode: "onsite"; submit: (input: OnsiteReceptionInput) => Outcome }
);

type Errors = Partial<Record<"comment" | "signature" | "signerName" | "form", string>>;

/** Recepción: decisión, observaciones (obligatorias salvo "Aceptado"), firma y, según el modo, nombre o próxima preventiva. */
export function ReceptionForm(props: ReceptionFormProps) {
  const { orderId, mode } = props;
  const c = copy[resolveLocale(useLocale())];
  const ids = useId();
  const [decision, setDecision] = useState<ReceptionDecision>("accepted");
  const [comment, setComment] = useState("");
  const [signerName, setSignerName] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [requestNext, setRequestNext] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  const send = () => {
    const local: Errors = {};
    if (decision !== "accepted" && comment.trim() === "") local.comment = c.messages.comment;
    if (mode === "onsite" && signerName.trim() === "") local.signerName = c.messages.signerName;
    if (!signature) local.signature = c.messages.signature;
    setErrors(local);
    if (Object.keys(local).length > 0 || !signature) return;

    startTransition(async () => {
      const common = { orderId, decision, comment, signature };
      const result =
        props.mode === "remote"
          ? await props.submit({ ...common, requestNext })
          : await props.submit({ ...common, signerName });
      if (!result.ok) {
        setErrors({
          ...(result.error.fields ?? {}),
          form: result.error.fields ? undefined : result.error.message,
        });
        return;
      }
      setDone(true);
    });
  };

  if (done) {
    return (
      <p role="status" className="flex items-center gap-2 text-base font-semibold text-success-fg">
        <CheckCircle2Icon aria-hidden="true" className="size-5" />
        {c.done}
      </p>
    );
  }

  const fieldError = (key: keyof Errors) =>
    errors[key] ? (
      <p id={`${ids}-${key}-error`} role="alert" className="text-sm text-destructive">
        {errors[key]}
      </p>
    ) : null;

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold text-fg">{c.decision}</legend>
        {receptionDecisions.map((value) => (
          <label
            key={value}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border px-4 text-sm text-fg has-[:checked]:border-primary"
          >
            <input
              type="radio"
              name={`${ids}-decision`}
              value={value}
              checked={decision === value}
              onChange={() => setDecision(value)}
              className="size-4 accent-primary"
            />
            {c.decisions[value]}
          </label>
        ))}
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${ids}-comment`}>{c.comment}</Label>
        <Textarea
          id={`${ids}-comment`}
          value={comment}
          maxLength={2000}
          aria-invalid={errors.comment ? true : undefined}
          aria-describedby={errors.comment ? `${ids}-comment-error` : undefined}
          onChange={(event) => setComment(event.target.value)}
        />
        {fieldError("comment")}
      </div>

      {mode === "onsite" ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${ids}-signer`}>{c.signerName}</Label>
          <Input
            id={`${ids}-signer`}
            value={signerName}
            maxLength={200}
            className="h-11"
            aria-invalid={errors.signerName ? true : undefined}
            aria-describedby={errors.signerName ? `${ids}-signerName-error` : undefined}
            onChange={(event) => setSignerName(event.target.value)}
          />
          {fieldError("signerName")}
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold text-fg">{c.signature}</p>
        <SignaturePad
          onConfirm={(dataUrl) => {
            setSignature(dataUrl);
            setErrors((prev) => ({ ...prev, signature: undefined }));
          }}
        />
        {signature ? (
          <p className="text-sm font-semibold text-success-fg">{c.signatureReady}</p>
        ) : null}
        {fieldError("signature")}
      </div>

      {mode === "remote" ? (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-fg">
          <input
            type="checkbox"
            checked={requestNext}
            onChange={(event) => setRequestNext(event.target.checked)}
            className="size-4 accent-primary"
          />
          {c.requestNext}
        </label>
      ) : null}

      <Button
        type="button"
        className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
        disabled={pending}
        onClick={send}
      >
        {c.submit}
      </Button>
      {fieldError("form")}
    </div>
  );
}
