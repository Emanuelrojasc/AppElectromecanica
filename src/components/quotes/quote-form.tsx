"use client";

import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { type FormEvent, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import type { Result } from "@/lib/result";
import { type CreateQuoteInput, QUOTE_CURRENCIES } from "@/lib/validation/quotes";
import { FormField } from "./form-field";

const copy = defineCopy({
  es: {
    form: "Nueva cotización",
    client: "Cliente",
    chooseClient: "Elija el cliente",
    order: "Orden",
    description: "Descripción",
    currency: "Moneda",
    validUntil: "Vigente hasta",
    validHint: "Por defecto, 15 días desde hoy.",
    submit: "Crear cotización",
  },
  en: {
    form: "New quote",
    client: "Client",
    chooseClient: "Choose the client",
    order: "Order",
    description: "Description",
    currency: "Currency",
    validUntil: "Valid until",
    validHint: "By default, 15 days from today.",
    submit: "Create quote",
  },
});

export type QuoteFormOrder = { id: string; number: string; clientId: string; clientName: string };

type QuoteFormProps = {
  clients: { id: string; name: string }[];
  order: QuoteFormOrder | null;
  defaultValidUntil: string;
  createQuote: (input: CreateQuoteInput) => Promise<Result<{ id: string }>>;
};

/** Datos generales de la cotización; al crearla abre el detalle para agregar ítems. */
export function QuoteForm({ clients, order, defaultValidUntil, createQuote }: QuoteFormProps) {
  const c = copy[resolveLocale(useLocale())];
  const router = useRouter();
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // onSubmit en vez de action=: React no limpia los campos y el usuario no pierde lo escrito ante un error.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const text = (name: string) => String(formData.get(name) ?? "");
      const result = await createQuote({
        clientId: order?.clientId ?? text("clientId"),
        workOrderId: order?.id,
        description: text("description"),
        currency: text("currency") as CreateQuoteInput["currency"],
        validUntil: text("validUntil"),
      });
      if (!result.ok) {
        setFields(result.error.fields ?? {});
        setError(result.error.message);
        return;
      }
      router.push(`/quotes/${result.data.id}`);
    });
  };

  return (
    <form
      onSubmit={submit}
      aria-label={c.form}
      className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-6"
    >
      {order ? (
        <p className="text-sm text-fg">
          {c.order}: <span className="font-semibold tabular-nums">{order.number}</span> · {c.client}
          : <span className="font-semibold">{order.clientName}</span>
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <Label htmlFor="quote-client">{c.client}</Label>
          <select
            id="quote-client"
            name="clientId"
            defaultValue=""
            aria-invalid={fields.clientId ? true : undefined}
            aria-describedby={fields.clientId ? "quote-client-error" : undefined}
            className="h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg"
          >
            <option value="" disabled>
              {c.chooseClient}
            </option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>
          {fields.clientId ? (
            <p id="quote-client-error" className="text-sm text-destructive">
              {fields.clientId}
            </p>
          ) : null}
        </div>
      )}
      <FormField
        id="quote-description"
        name="description"
        label={c.description}
        maxLength={2000}
        error={fields.description}
      />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="quote-currency">{c.currency}</Label>
          <select
            id="quote-currency"
            name="currency"
            defaultValue="CRC"
            className="h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg"
          >
            {QUOTE_CURRENCIES.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </select>
        </div>
        <FormField
          id="quote-valid-until"
          name="validUntil"
          type="date"
          label={c.validUntil}
          hint={c.validHint}
          defaultValue={defaultValidUntil}
          error={fields.validUntil}
        />
      </div>
      {error && Object.keys(fields).length === 0 ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button
        type="submit"
        className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
        disabled={pending}
      >
        {c.submit}
      </Button>
    </form>
  );
}
