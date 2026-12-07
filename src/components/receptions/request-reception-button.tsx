"use client";

import { useLocale } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import type { OrderStatus } from "@/lib/orders/state-machine";
import type { Result } from "@/lib/result";

const copy = defineCopy({
  es: { request: "Solicitar recepción", sending: "Solicitando…" },
  en: { request: "Request acceptance", sending: "Requesting…" },
});

type RequestReceptionButtonProps = {
  orderId: string;
  requestReception: (input: { orderId: string }) => Promise<Result<{ status: OrderStatus }>>;
};

/** Pasa la orden finalizada a "Pendiente de recepción" (genera el borrador y avisa al cliente). */
export function RequestReceptionButton({ orderId, requestReception }: RequestReceptionButtonProps) {
  const c = copy[resolveLocale(useLocale())];
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await requestReception({ orderId });
            setError(result.ok ? null : result.error.message);
          })
        }
      >
        {pending ? c.sending : c.request}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
