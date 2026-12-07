import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PART_CURRENCIES } from "@/lib/validation/parts";

export type PartFormCopy = {
  newPart: string;
  editPart: string;
  code: string;
  name: string;
  unit: string;
  salePrice: string;
  currency: string;
  unitCost: string;
  unitCostHint: string;
  save: string;
  cancel: string;
};

export type PartFormValues = {
  id: string;
  code: string;
  name: string;
  unit: string;
  salePrice: string;
  currency: string;
  unitCost: string;
};

type PartFormProps = {
  action: (formData: FormData) => Promise<void>;
  copy: PartFormCopy;
  values: PartFormValues | null;
  canEditCost: boolean;
  fieldError: (name: string) => string | undefined;
  cancelHref: string;
};

/** Alta o edición de un repuesto. El campo de costo solo aparece con costs.view. */
export function PartForm({
  action,
  copy: c,
  values,
  canEditCost,
  fieldError,
  cancelHref,
}: PartFormProps) {
  const field = (
    name: "code" | "name" | "unit" | "salePrice" | "unitCost",
    defaultValue: string,
    inputMode?: "decimal",
  ) => {
    const message = fieldError(name);
    return (
      <div className="flex flex-col gap-2">
        <Label htmlFor={`part-${name}`}>{c[name]}</Label>
        <Input
          id={`part-${name}`}
          name={name}
          defaultValue={defaultValue}
          inputMode={inputMode}
          className="h-11 tabular-nums"
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? `part-${name}-error` : undefined}
        />
        {message ? (
          <p id={`part-${name}-error`} className="text-sm text-destructive">
            {message}
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <form
      action={action}
      aria-label={values ? c.editPart : c.newPart}
      className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-6"
    >
      <h2 className="text-lg font-bold text-fg">{values ? c.editPart : c.newPart}</h2>
      {values ? <input type="hidden" name="partId" value={values.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        {field("code", values?.code ?? "")}
        {field("name", values?.name ?? "")}
        {field("unit", values?.unit ?? "unidad")}
        {field("salePrice", values?.salePrice ?? "", "decimal")}
        <div className="flex flex-col gap-2">
          <Label htmlFor="part-currency">{c.currency}</Label>
          <select
            id="part-currency"
            name="currency"
            defaultValue={values?.currency ?? "CRC"}
            className="h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg"
          >
            {PART_CURRENCIES.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </select>
        </div>
        {canEditCost ? (
          <div className="flex flex-col gap-1">
            {field("unitCost", values?.unitCost ?? "", "decimal")}
            <p className="text-xs text-fg-muted">{c.unitCostHint}</p>
          </div>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" className="h-11 bg-cta px-6 text-cta-foreground hover:bg-cta/90">
          {c.save}
        </Button>
        {values ? (
          <Link
            href={cancelHref}
            className="inline-flex h-11 items-center rounded-lg border border-border px-6 text-sm font-semibold text-fg"
          >
            {c.cancel}
          </Link>
        ) : null}
      </div>
    </form>
  );
}
