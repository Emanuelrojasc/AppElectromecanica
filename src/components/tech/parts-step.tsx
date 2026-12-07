"use client";

import { useQuery } from "@tanstack/react-query";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useLocale } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import type { WizardActions, WizardPart } from "./wizard-types";

const copy = defineCopy({
  es: {
    list: "Repuestos usados",
    empty: "Todavía no hay repuestos registrados.",
    search: "Buscar repuesto",
    searchHint: "Escriba el código o el nombre.",
    matches: "Repuestos del catálogo",
    noMatches: "Ningún repuesto coincide con la búsqueda.",
    quantity: "Cantidad",
    add: "Agregar repuesto",
    remove: "Quitar",
    loadError: "No se pudo cargar el catálogo.",
    retry: "Reintentar",
    choose: "Elija un repuesto del catálogo.",
    readOnly: "La orden no está en progreso: los repuestos son de solo lectura.",
  },
  en: {
    list: "Parts used",
    empty: "No parts have been recorded yet.",
    search: "Search part",
    searchHint: "Type the code or the name.",
    matches: "Catalog parts",
    noMatches: "No part matches the search.",
    quantity: "Quantity",
    add: "Add part",
    remove: "Remove",
    loadError: "The catalog could not be loaded.",
    retry: "Retry",
    choose: "Choose a part from the catalog.",
    readOnly: "The order is not in progress: parts are read-only.",
  },
});

const MAX_MATCHES = 8;

type PartsStepProps = {
  orderId: string;
  status: string;
  parts: WizardPart[];
  actions: Pick<WizardActions, "listParts" | "addOrderPart" | "removeOrderPart">;
};

/** Paso Repuestos: el técnico registra nombre y cantidad; nunca ve costos ni precios. */
export function PartsStep({ orderId, status, parts, actions }: PartsStepProps) {
  const locale = resolveLocale(useLocale());
  const c = copy[locale];
  const ids = useId();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const editable = status === "in_progress";
  const errorId = `${ids}-error`;
  const number = new Intl.NumberFormat(locale === "en" ? "en-US" : "es-CR", {
    maximumFractionDigits: 2,
  });

  const catalog = useQuery({
    queryKey: ["parts-catalog", orderId],
    enabled: editable,
    queryFn: async () => {
      const result = await actions.listParts({ orderId });
      if (!result.ok) throw new Error(result.error.code);
      return result.data;
    },
  });

  const term = query.trim().toLowerCase();
  const matches = (catalog.data ?? [])
    .filter(
      (p) => !term || p.code.toLowerCase().includes(term) || p.name.toLowerCase().includes(term),
    )
    .slice(0, MAX_MATCHES);

  const add = () =>
    startTransition(async () => {
      if (!selected) {
        setError(c.choose);
        return;
      }
      const result = await actions.addOrderPart({ orderId, partId: selected, quantity });
      if (!result.ok) {
        setError(
          result.error.fields?.quantity ?? result.error.fields?.partId ?? result.error.message,
        );
        return;
      }
      setError(null);
      setSelected(null);
      setQuery("");
      setQuantity("1");
    });

  const remove = (orderPartId: string) =>
    startTransition(async () => {
      const result = await actions.removeOrderPart({ orderId, orderPartId });
      setError(result.ok ? null : result.error.message);
    });

  return (
    <div className="flex flex-col gap-6">
      {!editable ? <p className="text-sm text-warning-fg">{c.readOnly}</p> : null}

      {parts.length === 0 ? (
        <p className="rounded-lg border border-border p-4 text-sm text-fg-muted">{c.empty}</p>
      ) : (
        <ul aria-label={c.list} className="flex flex-col gap-2">
          {parts.map((part) => {
            const label = `${part.name} × ${number.format(part.quantity)}`;
            return (
              <li
                key={part.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border p-4"
              >
                <span className="text-base text-fg tabular-nums">{label}</span>
                {editable ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 px-4"
                    disabled={pending}
                    aria-label={`${c.remove}: ${part.name}`}
                    onClick={() => remove(part.id)}
                  >
                    <Trash2Icon aria-hidden="true" />
                    {c.remove}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {editable ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${ids}-search`}>{c.search}</Label>
            <Input
              id={`${ids}-search`}
              type="search"
              value={query}
              className="h-11"
              aria-describedby={`${ids}-hint`}
              onChange={(event) => setQuery(event.target.value)}
            />
            <p id={`${ids}-hint`} className="text-sm text-fg-muted">
              {c.searchHint}
            </p>
          </div>

          {catalog.isPending ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
          ) : catalog.isError ? (
            <div className="flex flex-wrap items-center gap-3">
              <p role="alert" className="text-sm text-destructive">
                {c.loadError}
              </p>
              <Button
                type="button"
                variant="outline"
                className="h-11 px-4"
                onClick={() => void catalog.refetch()}
              >
                {c.retry}
              </Button>
            </div>
          ) : matches.length === 0 ? (
            <p className="text-sm text-fg-muted">{c.noMatches}</p>
          ) : (
            <ul aria-label={c.matches} className="flex flex-col gap-2">
              {matches.map((part) => (
                <li key={part.id}>
                  <button
                    type="button"
                    aria-pressed={selected === part.id}
                    onClick={() => setSelected(part.id)}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-lg border px-4 py-2 text-left text-sm transition-colors duration-150 ${
                      selected === part.id
                        ? "border-accent bg-background font-semibold text-fg"
                        : "border-border text-fg hover:bg-background"
                    }`}
                  >
                    <span className="tabular-nums text-fg-muted">{part.code}</span>
                    <span>{part.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-col gap-2">
            <Label htmlFor={`${ids}-quantity`}>{c.quantity}</Label>
            <div className="flex flex-wrap gap-3">
              <Input
                id={`${ids}-quantity`}
                inputMode="decimal"
                value={quantity}
                className="h-11 w-32 tabular-nums"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                onChange={(event) => setQuantity(event.target.value)}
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
        </div>
      ) : null}
    </div>
  );
}
