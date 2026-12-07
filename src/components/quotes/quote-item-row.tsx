"use client";

import { Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { quoteItemKindLabel } from "@/lib/quotes/labels";
import { QUOTE_ITEM_KINDS, type QuoteItemKind } from "@/lib/validation/quotes";
import { FormField } from "./form-field";

export type EditableItem = {
  key: string;
  kind: QuoteItemKind;
  partId: string;
  description: string;
  quantity: string;
  unitPrice: string;
  isTaxExempt: boolean;
};

export type CatalogPart = { id: string; code: string; name: string; salePrice: number };

export type ItemRowCopy = {
  item: (n: number) => string;
  kind: string;
  part: string;
  choosePart: string;
  description: string;
  quantity: string;
  unitPrice: string;
  exempt: string;
  remove: string;
};

type QuoteItemRowProps = {
  index: number;
  item: EditableItem;
  parts: CatalogPart[];
  locale: "es" | "en";
  copy: ItemRowCopy;
  errors: (field: string) => string | undefined;
  onChange: (patch: Partial<EditableItem>) => void;
  onRemove: () => void;
};

/** Una fila editable de la cotización: tipo, repuesto (si aplica), descripción, cantidad, precio y exención. */
export function QuoteItemRow({
  index,
  item,
  parts,
  locale,
  copy: c,
  errors,
  onChange,
  onRemove,
}: QuoteItemRowProps) {
  const id = `item-${item.key}`;
  const select = "h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg";

  const choosePart = (partId: string) => {
    const part = parts.find((p) => p.id === partId);
    onChange(
      part ? { partId, description: part.name, unitPrice: String(part.salePrice) } : { partId: "" },
    );
  };

  return (
    <fieldset className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <legend className="px-1 text-xs font-semibold tracking-[0.24em] text-fg-muted uppercase">
        {c.item(index + 1)}
      </legend>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-kind`}>{c.kind}</Label>
          <select
            id={`${id}-kind`}
            value={item.kind}
            className={select}
            onChange={(event) => onChange({ kind: event.target.value as QuoteItemKind })}
          >
            {QUOTE_ITEM_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {quoteItemKindLabel[kind][locale]}
              </option>
            ))}
          </select>
        </div>
        {item.kind === "part" ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-part`}>{c.part}</Label>
            <select
              id={`${id}-part`}
              value={item.partId}
              className={select}
              aria-invalid={errors("partId") ? true : undefined}
              aria-describedby={errors("partId") ? `${id}-part-error` : undefined}
              onChange={(event) => choosePart(event.target.value)}
            >
              <option value="">{c.choosePart}</option>
              {parts.map((part) => (
                <option key={part.id} value={part.id}>
                  {part.code} · {part.name}
                </option>
              ))}
            </select>
            {errors("partId") ? (
              <p id={`${id}-part-error`} className="text-sm text-destructive">
                {errors("partId")}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
      <FormField
        id={`${id}-description`}
        label={c.description}
        value={item.description}
        maxLength={500}
        error={errors("description")}
        onChange={(event) => onChange({ description: event.target.value })}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id={`${id}-quantity`}
          label={c.quantity}
          inputMode="decimal"
          value={item.quantity}
          className="tabular-nums"
          error={errors("quantity")}
          onChange={(event) => onChange({ quantity: event.target.value })}
        />
        <FormField
          id={`${id}-price`}
          label={c.unitPrice}
          inputMode="decimal"
          value={item.unitPrice}
          className="tabular-nums"
          error={errors("unitPrice")}
          onChange={(event) => onChange({ unitPrice: event.target.value })}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-h-11 items-center gap-2">
          <input
            id={`${id}-exempt`}
            type="checkbox"
            checked={item.isTaxExempt}
            className="size-4 accent-primary"
            onChange={(event) => onChange({ isTaxExempt: event.target.checked })}
          />
          <Label htmlFor={`${id}-exempt`} className="font-normal">
            {c.exempt}
          </Label>
        </div>
        <Button type="button" variant="outline" className="h-11 px-4" onClick={onRemove}>
          <Trash2Icon aria-hidden="true" />
          {c.remove}
        </Button>
      </div>
    </fieldset>
  );
}
