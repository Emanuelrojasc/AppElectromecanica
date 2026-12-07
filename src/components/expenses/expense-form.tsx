"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { type ReceiptActions, uploadReceipt } from "@/lib/expenses/receipt-upload";
import type { Result } from "@/lib/result";
import {
  costaRicaToday,
  EXPENSE_CURRENCIES,
  type ExpenseFormValues,
  type ExpenseInput,
  emptyExpenseValues,
  expenseSchema,
} from "@/lib/validation/expenses";
import { ExpenseField, fieldA11y } from "./expense-field";

const copy = defineCopy({
  es: {
    newTitle: "Nuevo gasto",
    editTitle: "Corregir gasto rechazado",
    order: "Orden",
    chooseOrder: "Elija la orden",
    category: "Categoría",
    chooseCategory: "Elija la categoría",
    spentOn: "Fecha del gasto",
    amount: "Monto",
    currency: "Moneda",
    vendor: "Comercio (opcional)",
    notes: "Notas (opcional)",
    reimbursable: "Reembolsable",
    billable: "Facturable al cliente",
    receipt: "Foto del comprobante (opcional)",
    submit: "Enviar gasto",
    resubmit: "Enviar corrección",
    saved: "Gasto enviado a revisión.",
    receiptFailed:
      "El gasto se guardó, pero el comprobante no se subió. Envíe de nuevo para reintentar.",
  },
  en: {
    newTitle: "New expense",
    editTitle: "Correct rejected expense",
    order: "Order",
    chooseOrder: "Choose the order",
    category: "Category",
    chooseCategory: "Choose the category",
    spentOn: "Expense date",
    amount: "Amount",
    currency: "Currency",
    vendor: "Vendor (optional)",
    notes: "Notes (optional)",
    reimbursable: "Reimbursable",
    billable: "Billable to the client",
    receipt: "Receipt photo (optional)",
    submit: "Submit expense",
    resubmit: "Submit correction",
    saved: "Expense submitted for review.",
    receiptFailed:
      "The expense was saved, but the receipt was not uploaded. Submit again to retry.",
  },
});

type Option = { id: string; label: string };
type UpdateInput = Omit<ExpenseFormValues, "workOrderId" | "clientRequestId"> & {
  expenseId: string;
};

export type ExpenseFormProps = ReceiptActions & {
  orders: Option[];
  categories: Option[];
  editing?: { expenseId: string; values: ExpenseFormValues };
  submitExpense: (input: ExpenseFormValues) => Promise<Result<{ id: string; workOrderId: string }>>;
  updateRejectedExpense: (input: UpdateInput) => Promise<Result<{ id: string }>>;
};

const selectClass = "h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-fg";

/** Alta de un gasto (o corrección de uno rechazado) con foto del comprobante comprimida en el navegador. */
export function ExpenseForm(props: ExpenseFormProps) {
  const { orders, categories, editing } = props;
  const c = copy[resolveLocale(useLocale())];
  const router = useRouter();
  const [receipt, setReceipt] = useState<File | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const form = useForm<ExpenseFormValues, unknown, ExpenseInput>({
    resolver: zodResolver(expenseSchema),
    defaultValues: editing?.values ?? emptyExpenseValues(),
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setMessage(null);
    const { workOrderId: _order, clientRequestId: _request, ...fields } = values;
    const result = editing
      ? await props.updateRejectedExpense({ ...fields, expenseId: editing.expenseId })
      : await props.submitExpense(values);
    if (!result.ok) {
      for (const [field, text] of Object.entries(result.error.fields ?? {})) {
        form.setError(field as keyof ExpenseFormValues, { message: text });
      }
      setMessage({ ok: false, text: result.error.message });
      return;
    }
    if (receipt && !(await uploadReceipt(result.data.id, receipt, props))) {
      setMessage({ ok: false, text: c.receiptFailed });
      return;
    }
    setReceipt(null);
    setMessage({ ok: true, text: c.saved });
    if (editing) router.push("/tech/expenses");
    else form.reset(emptyExpenseValues());
  });

  const err = (name: keyof ExpenseFormValues) => errors[name]?.message;
  const a11y = (name: keyof ExpenseFormValues) => fieldA11y(`expense-${name}`, err(name));
  const orderLabel = orders.find((o) => o.id === editing?.values.workOrderId)?.label;

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-label={editing ? c.editTitle : c.newTitle}
      className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-6"
    >
      <p className="text-sm font-semibold text-fg">{editing ? c.editTitle : c.newTitle}</p>
      <div className="grid gap-4 md:grid-cols-2">
        {editing ? (
          <p className="text-sm text-fg">
            {c.order}: <span className="font-semibold tabular-nums">{orderLabel}</span>
          </p>
        ) : (
          <ExpenseField id="expense-workOrderId" label={c.order} error={err("workOrderId")}>
            <select
              {...a11y("workOrderId")}
              {...form.register("workOrderId")}
              className={selectClass}
            >
              <option value="">{c.chooseOrder}</option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </ExpenseField>
        )}
        <ExpenseField id="expense-categoryId" label={c.category} error={err("categoryId")}>
          <select {...a11y("categoryId")} {...form.register("categoryId")} className={selectClass}>
            <option value="">{c.chooseCategory}</option>
            {categories.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </ExpenseField>
        <ExpenseField id="expense-spentOn" label={c.spentOn} error={err("spentOn")}>
          <Input
            type="date"
            max={costaRicaToday()}
            className="h-11"
            {...a11y("spentOn")}
            {...form.register("spentOn")}
          />
        </ExpenseField>
        <div className="grid grid-cols-[1fr_auto] items-start gap-2">
          <ExpenseField id="expense-amount" label={c.amount} error={err("amount")}>
            <Input
              inputMode="decimal"
              className="h-11 tabular-nums"
              {...a11y("amount")}
              {...form.register("amount")}
            />
          </ExpenseField>
          <ExpenseField id="expense-currency" label={c.currency}>
            <select {...a11y("currency")} {...form.register("currency")} className={selectClass}>
              {EXPENSE_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </ExpenseField>
        </div>
        <ExpenseField id="expense-vendor" label={c.vendor} error={err("vendor")}>
          <Input
            className="h-11"
            maxLength={200}
            {...a11y("vendor")}
            {...form.register("vendor")}
          />
        </ExpenseField>
        <ExpenseField id="expense-receipt" label={c.receipt}>
          <Input
            id="expense-receipt"
            type="file"
            accept="image/*"
            capture="environment"
            className="h-11"
            onChange={(event) => setReceipt(event.currentTarget.files?.[0] ?? null)}
          />
        </ExpenseField>
      </div>
      <ExpenseField id="expense-notes" label={c.notes} error={err("notes")}>
        <textarea
          rows={3}
          maxLength={2000}
          className="rounded-lg border border-border bg-surface p-3 text-sm text-fg"
          {...a11y("notes")}
          {...form.register("notes")}
        />
      </ExpenseField>
      <div className="flex flex-wrap gap-6">
        {(["reimbursable", "billable"] as const).map((name) => (
          <label key={name} className="flex min-h-11 items-center gap-3 text-sm text-fg">
            <input type="checkbox" className="size-5 accent-accent" {...form.register(name)} />
            {c[name]}
          </label>
        ))}
      </div>
      {message ? (
        <p
          role={message.ok ? "status" : "alert"}
          className={`text-sm ${message.ok ? "text-success" : "text-destructive"}`}
        >
          {message.text}
        </p>
      ) : null}
      <Button
        type="submit"
        disabled={isSubmitting}
        className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
      >
        {editing ? c.resubmit : c.submit}
      </Button>
    </form>
  );
}
