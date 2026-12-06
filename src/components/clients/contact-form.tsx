"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Result } from "@/lib/result";
import { type ContactFormValues, type ContactInput, contactSchema } from "@/lib/validation/sites";

type TextField = "name" | "position" | "email" | "phone";
type CheckField = "isPrimary" | "receivesReports";

export type ContactFormLabels = Record<TextField | CheckField | "title" | "save" | "saved", string>;

type ContactFormProps = {
  labels: ContactFormLabels;
  action: (input: ContactInput) => Promise<Result<unknown>>;
  defaultValues?: Partial<ContactFormValues>;
};

const EMPTY: ContactFormValues = {
  name: "",
  position: "",
  email: "",
  phone: "",
  isPrimary: false,
  receivesReports: false,
  locale: "es",
};

const TEXT_FIELDS: { name: TextField; type: "text" | "email" | "tel" }[] = [
  { name: "name", type: "text" },
  { name: "position", type: "text" },
  { name: "email", type: "email" },
  { name: "phone", type: "tel" },
];
const CHECK_FIELDS: CheckField[] = ["isPrimary", "receivesReports"];

/** Formulario de contacto (crear o editar). "Recibe informes" sin correo no se envía. */
export function ContactForm({ labels, action, defaultValues }: ContactFormProps) {
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const form = useForm<ContactFormValues, unknown, ContactInput>({
    resolver: zodResolver(contactSchema),
    defaultValues: { ...EMPTY, ...defaultValues },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setMessage(null);
    const result = await action(values);
    if (result.ok) {
      if (!defaultValues) form.reset(EMPTY);
      setMessage({ ok: true, text: labels.saved });
      return;
    }
    for (const [field, text] of Object.entries(result.error.fields ?? {})) {
      form.setError(field as keyof ContactFormValues, { message: text });
    }
    setMessage({ ok: false, text: result.error.message });
  });

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-label={labels.title}
      className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4"
    >
      <p className="text-sm font-semibold text-fg">{labels.title}</p>
      <div className="grid gap-4 md:grid-cols-2">
        {TEXT_FIELDS.map(({ name, type }) => {
          const error = errors[name]?.message;
          const id = `contact-${name}`;
          return (
            <div key={name} className="flex flex-col gap-2">
              <Label htmlFor={id}>{labels[name]}</Label>
              <Input
                id={id}
                type={type}
                className="h-11"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${id}-error` : undefined}
                {...form.register(name)}
              />
              {error ? (
                <p id={`${id}-error`} className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-6">
        {CHECK_FIELDS.map((name) => (
          <div key={name} className="flex min-h-11 items-center gap-3">
            <Controller
              control={form.control}
              name={name}
              render={({ field }) => (
                <Checkbox
                  id={`contact-${name}`}
                  checked={Boolean(field.value)}
                  onCheckedChange={(checked) => field.onChange(checked === true)}
                />
              )}
            />
            <Label htmlFor={`contact-${name}`} className="font-normal">
              {labels[name]}
            </Label>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button
          type="submit"
          disabled={isSubmitting}
          className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
        >
          {labels.save}
        </Button>
        {message ? (
          <p
            role={message.ok ? "status" : "alert"}
            className={message.ok ? "text-sm text-success" : "text-sm text-destructive"}
          >
            {message.text}
          </p>
        ) : null}
      </div>
    </form>
  );
}
