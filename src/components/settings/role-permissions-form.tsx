"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { Result } from "@/lib/result";

type Scope = "internal" | "client";
type Permission = { code: string; description: string; scope: Scope };
type FormState = Result<void> | null;

type RolePermissionsFormProps = {
  roleId: string;
  scope: Scope;
  permissions: Permission[];
  granted: string[];
  labels: { legend: string; save: string; saved: string };
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
};

/** Agrupa los códigos por su prefijo (clients, orders, …) conservando el orden del catálogo. */
function groupByPrefix(permissions: Permission[]): [string, Permission[]][] {
  const groups = new Map<string, Permission[]>();
  for (const permission of permissions) {
    const prefix = permission.code.split(".")[0] ?? permission.code;
    groups.set(prefix, [...(groups.get(prefix) ?? []), permission]);
  }
  return [...groups.entries()];
}

export function RolePermissionsForm({
  roleId,
  scope,
  permissions,
  granted,
  labels,
  action,
}: RolePermissionsFormProps) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, null);
  // Solo permisos del mismo alcance que el rol: un rol de cliente nunca ve costs.view.
  const offered = permissions.filter((permission) => permission.scope === scope);
  const grantedSet = new Set(granted);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="roleId" value={roleId} />
      <p className="text-sm font-medium text-fg">{labels.legend}</p>
      <div className="grid gap-4 md:grid-cols-2">
        {groupByPrefix(offered).map(([prefix, items]) => (
          <fieldset key={prefix} className="flex flex-col gap-1">
            <legend className="mb-1 text-xs font-semibold tracking-[0.24em] text-fg-muted uppercase">
              {prefix}
            </legend>
            {items.map((permission) => {
              const id = `${roleId}-${permission.code}`;
              return (
                <div key={permission.code} className="flex min-h-11 items-center gap-3">
                  <Checkbox
                    id={id}
                    name="codes"
                    value={permission.code}
                    defaultChecked={grantedSet.has(permission.code)}
                  />
                  <Label htmlFor={id} className="flex flex-col items-start gap-0 font-normal">
                    <span className="text-sm text-fg">{permission.description}</span>
                    <code className="text-xs text-fg-muted">{permission.code}</code>
                  </Label>
                </div>
              );
            })}
          </fieldset>
        ))}
      </div>
      <div className="flex items-center gap-4">
        <Button
          type="submit"
          disabled={pending}
          className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
        >
          {labels.save}
        </Button>
        {state?.ok ? (
          <p role="status" className="text-sm text-success">
            {labels.saved}
          </p>
        ) : null}
        {state && !state.ok ? (
          <p role="alert" className="text-sm text-destructive">
            {state.error.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
