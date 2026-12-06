"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Result } from "@/lib/result";
import {
  PROVINCE_LABELS,
  PROVINCES,
  type SiteFormValues,
  type SiteInput,
  siteSchema,
} from "@/lib/validation/sites";

type TextField = "name" | "canton" | "district" | "address" | "latitude" | "longitude";

export type SiteFormLabels = Record<TextField | "province" | "title" | "save" | "saved", string>;

type SiteFormProps = {
  labels: SiteFormLabels;
  action: (input: SiteInput) => Promise<Result<unknown>>;
  defaultValues?: Partial<SiteFormValues>;
};

const EMPTY: SiteFormValues = {
  name: "",
  province: "san_jose",
  canton: "",
  district: "",
  address: "",
  latitude: "",
  longitude: "",
};

const TEXT_FIELDS: { name: TextField; inputMode?: "decimal" }[] = [
  { name: "name" },
  { name: "canton" },
  { name: "district" },
  { name: "address" },
  { name: "latitude", inputMode: "decimal" },
  { name: "longitude", inputMode: "decimal" },
];

const PROVINCE_ITEMS = PROVINCES.map((value) => ({ value, label: PROVINCE_LABELS[value] }));

/** Formulario de sede (crear o editar): valida en el cliente con el mismo esquema que la acción. */
export function SiteForm({ labels, action, defaultValues }: SiteFormProps) {
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const form = useForm<SiteFormValues, unknown, SiteInput>({
    resolver: zodResolver(siteSchema),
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
      form.setError(field as keyof SiteFormValues, { message: text });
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
        <div className="flex flex-col gap-2">
          <Label htmlFor="site-province">{labels.province}</Label>
          <Controller
            control={form.control}
            name="province"
            render={({ field }) => (
              <Select
                items={PROVINCE_ITEMS}
                value={field.value}
                onValueChange={(value) => field.onChange(value)}
              >
                <SelectTrigger id="site-province" className="h-11 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROVINCE_ITEMS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
        {TEXT_FIELDS.map(({ name, inputMode }) => {
          const error = errors[name]?.message;
          const id = `site-${name}`;
          return (
            <div key={name} className="flex flex-col gap-2">
              <Label htmlFor={id}>{labels[name]}</Label>
              <Input
                id={id}
                inputMode={inputMode}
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
