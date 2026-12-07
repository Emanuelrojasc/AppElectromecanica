"use client";

import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { type FormEvent, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import type { Result } from "@/lib/result";
import type { AuthorizeWorkInput } from "@/lib/validation/quotes";
import { FormField } from "./form-field";

const copy = defineCopy({
  es: {
    title: "Registrar autorización directa",
    lead: "Úsela cuando el cliente autoriza el trabajo sin cotización. La orden pasa a Aprobada.",
    actor: "Quién autoriza",
    authorizedAt: "Fecha y hora",
    acceptedText: "Texto aceptado",
    evidence: "Evidencia",
    evidenceHint: "Opcional. Referencia del correo, mensaje o documento.",
    energized: "Trabajo energizado",
    authorizer: "Autorizador calificado",
    submit: "Registrar autorización",
  },
  en: {
    title: "Record direct authorization",
    lead: "Use it when the client authorizes the work without a quote. The order becomes Approved.",
    actor: "Authorized by",
    authorizedAt: "Date and time",
    acceptedText: "Accepted text",
    evidence: "Evidence",
    evidenceHint: "Optional. Reference to the email, message or document.",
    energized: "Energized work",
    authorizer: "Qualified authorizer",
    submit: "Record authorization",
  },
});

type AuthorizationFormProps = {
  orderId: string;
  defaultAuthorizedAt: string;
  authorizeWork: (orderId: string, data: AuthorizeWorkInput) => Promise<Result<{ id: string }>>;
};

/** Autorización directa sin presupuesto; un trabajo energizado exige el autorizador calificado. */
export function AuthorizationForm({
  orderId,
  defaultAuthorizedAt,
  authorizeWork,
}: AuthorizationFormProps) {
  const c = copy[resolveLocale(useLocale())];
  const router = useRouter();
  const [energized, setEnergized] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // onSubmit en vez de action=: React no limpia los campos y el usuario no pierde lo escrito ante un error.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const text = (name: string) => String(formData.get(name) ?? "");
      const result = await authorizeWork(orderId, {
        actor: text("actor"),
        authorizedAt: text("authorizedAt"),
        acceptedText: text("acceptedText"),
        evidence: text("evidence"),
        energized,
        qualifiedAuthorizer: text("qualifiedAuthorizer"),
      });
      if (!result.ok) {
        setFields(result.error.fields ?? {});
        setError(result.error.message);
        return;
      }
      router.push(`/orders/${orderId}`);
    });
  };

  return (
    <form
      onSubmit={submit}
      aria-labelledby="authorization-title"
      className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id="authorization-title" className="text-lg font-bold text-fg">
          {c.title}
        </h2>
        <p className="text-sm text-fg-muted">{c.lead}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <FormField id="auth-actor" name="actor" label={c.actor} error={fields.actor} />
        <FormField
          id="auth-at"
          name="authorizedAt"
          type="datetime-local"
          label={c.authorizedAt}
          defaultValue={defaultAuthorizedAt}
          error={fields.authorizedAt}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="auth-text">{c.acceptedText}</Label>
        <Textarea
          id="auth-text"
          name="acceptedText"
          maxLength={4000}
          aria-invalid={fields.acceptedText ? true : undefined}
          aria-describedby={fields.acceptedText ? "auth-text-error" : undefined}
        />
        {fields.acceptedText ? (
          <p id="auth-text-error" className="text-sm text-destructive">
            {fields.acceptedText}
          </p>
        ) : null}
      </div>
      <FormField id="auth-evidence" name="evidence" label={c.evidence} hint={c.evidenceHint} />
      <div className="flex min-h-11 items-center gap-2">
        <input
          id="auth-energized"
          type="checkbox"
          checked={energized}
          onChange={(event) => setEnergized(event.target.checked)}
          className="size-4 accent-primary"
        />
        <Label htmlFor="auth-energized" className="font-normal">
          {c.energized}
        </Label>
      </div>
      {energized ? (
        <FormField
          id="auth-authorizer"
          name="qualifiedAuthorizer"
          label={c.authorizer}
          error={fields.qualifiedAuthorizer}
        />
      ) : null}
      {error && Object.keys(fields).length === 0 ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="outline" className="h-11 w-fit px-6" disabled={pending}>
        {c.submit}
      </Button>
    </form>
  );
}
