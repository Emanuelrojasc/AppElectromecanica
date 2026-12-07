import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";

type ExpenseFieldProps = {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
};

/** Etiqueta, control y error bajo el campo; el control usa `fieldA11y` para aria-invalid y aria-describedby. */
export function ExpenseField({ id, label, error, children }: ExpenseFieldProps) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Atributos de accesibilidad del control según tenga o no error. */
export function fieldA11y(id: string, error?: string) {
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
  } as const;
}
