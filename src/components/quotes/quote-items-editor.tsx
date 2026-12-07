"use client";

import { PlusIcon, SendIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { computeQuoteTotals } from "@/lib/money/tax";
import type { Result } from "@/lib/result";
import type { SaveQuoteItemsInput } from "@/lib/validation/quotes";
import { type CatalogPart, type EditableItem, QuoteItemRow } from "./quote-item-row";
import { QuoteTotals } from "./quote-totals";

const copy = defineCopy({
  es: {
    row: {
      item: (n: number) => `Ítem ${n}`,
      kind: "Tipo",
      part: "Repuesto",
      choosePart: "Elija el repuesto",
      description: "Descripción",
      quantity: "Cantidad",
      unitPrice: "Precio unitario",
      exempt: "Exento de IVA",
      remove: "Quitar",
    },
    empty: "Todavía no hay ítems. Agregue el primero.",
    add: "Agregar ítem",
    save: "Guardar ítems",
    saved: "Ítems guardados.",
    send: "Enviar al cliente",
  },
  en: {
    row: {
      item: (n: number) => `Item ${n}`,
      kind: "Type",
      part: "Part",
      choosePart: "Choose the part",
      description: "Description",
      quantity: "Quantity",
      unitPrice: "Unit price",
      exempt: "Tax exempt",
      remove: "Remove",
    },
    empty: "There are no items yet. Add the first one.",
    add: "Add item",
    save: "Save items",
    saved: "Items saved.",
    send: "Send to client",
  },
});

type Totals = { subtotal: number; tax: number; total: number };

type QuoteItemsEditorProps = {
  quoteId: string;
  currency: string;
  taxRate: number;
  initialItems: EditableItem[];
  parts: CatalogPart[];
  canSend: boolean;
  saveQuoteItems: (input: SaveQuoteItemsInput) => Promise<Result<Totals>>;
  sendQuote: (quoteId: string) => Promise<Result<{ status: "sent" }>>;
};

const toNumber = (value: string) => {
  const n = Number(value.trim().replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

/** Ítems de una cotización en borrador con totales en vivo (misma fórmula que la base) y envío al cliente. */
export function QuoteItemsEditor(props: QuoteItemsEditorProps) {
  const locale = resolveLocale(useLocale());
  const c = copy[locale];
  const router = useRouter();
  const [items, setItems] = useState<EditableItem[]>(props.initialItems);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const totals = computeQuoteTotals(
    items.map((item) => ({
      quantity: toNumber(item.quantity),
      unitPrice: toNumber(item.unitPrice),
      isTaxExempt: item.isTaxExempt,
    })),
    props.taxRate,
  );

  const update = (key: string, patch: Partial<EditableItem>) => {
    setItems((all) => all.map((item) => (item.key === key ? { ...item, ...patch } : item)));
    setNotice(null);
  };
  const add = () =>
    setItems((all) => [
      ...all,
      {
        key: crypto.randomUUID(),
        kind: "labor",
        partId: "",
        description: "",
        quantity: "1",
        unitPrice: "",
        isTaxExempt: false,
      },
    ]);

  const save = async (): Promise<boolean> => {
    const result = await props.saveQuoteItems({
      quoteId: props.quoteId,
      items: items.map(({ key: _key, ...item }) => item),
    });
    if (!result.ok) {
      setFields(result.error.fields ?? {});
      setNotice({ kind: "error", text: result.error.fields?.items ?? result.error.message });
      return false;
    }
    setFields({});
    return true;
  };

  const onSave = () =>
    startTransition(async () => {
      if (await save()) setNotice({ kind: "ok", text: c.saved });
    });
  const onSend = () =>
    startTransition(async () => {
      if (!(await save())) return;
      const result = await props.sendQuote(props.quoteId);
      if (!result.ok) {
        setNotice({ kind: "error", text: result.error.message });
        return;
      }
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-6">
      {items.length === 0 ? (
        <p className="rounded-lg border border-border p-4 text-sm text-fg-muted">{c.empty}</p>
      ) : (
        items.map((item, index) => (
          <QuoteItemRow
            key={item.key}
            index={index}
            item={item}
            parts={props.parts}
            locale={locale}
            copy={c.row}
            errors={(field) => fields[`items.${index}.${field}`]}
            onChange={(patch) => update(item.key, patch)}
            onRemove={() => setItems((all) => all.filter((i) => i.key !== item.key))}
          />
        ))
      )}
      <Button type="button" variant="outline" className="h-11 w-fit px-6" onClick={add}>
        <PlusIcon aria-hidden="true" />
        {c.add}
      </Button>

      <QuoteTotals totals={totals} currency={props.currency} taxRate={props.taxRate} />

      {notice ? (
        <p
          role={notice.kind === "ok" ? "status" : "alert"}
          className={`text-sm ${notice.kind === "ok" ? "text-success-fg" : "text-destructive"}`}
        >
          {notice.text}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="outline"
          className="h-11 px-6"
          disabled={pending}
          onClick={onSave}
        >
          {c.save}
        </Button>
        {props.canSend ? (
          <Button
            type="button"
            className="h-11 bg-cta px-6 text-cta-foreground hover:bg-cta/90"
            disabled={pending || items.length === 0}
            onClick={onSend}
          >
            <SendIcon aria-hidden="true" />
            {c.send}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
