import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { RolePermissionsForm } from "@/components/settings/role-permissions-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import type { ErrorCode } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createRole, deactivateRole, saveRolePermissions } from "@/server/roles/actions";

const copy = defineCopy({
  es: {
    eyebrow: "CONFIGURACIÓN",
    lead: "Defina qué puede hacer cada rol. Los cambios valen desde la siguiente solicitud.",
    scope: "Alcance",
    internal: "Interno",
    client: "Cliente",
    create: "Crear rol",
    save: "Guardar permisos",
    deactivate: "Desactivar rol",
  },
  en: {
    eyebrow: "SETTINGS",
    lead: "Define what each role can do. Changes apply from the next request.",
    scope: "Scope",
    internal: "Internal",
    client: "Client",
    create: "Create role",
    save: "Save permissions",
    deactivate: "Deactivate role",
  },
});

const ERROR_CODES = new Set([
  "VALIDATION_FAILED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "INTERNAL",
]);

async function createRoleAction(formData: FormData) {
  "use server";
  const result = await createRole(null, formData);
  redirect(result?.ok ? "/settings/roles" : `/settings/roles?error=${result?.error.code}`);
}

async function deactivateRoleAction(formData: FormData) {
  "use server";
  const result = await deactivateRole(String(formData.get("roleId") ?? ""));
  redirect(result.ok ? "/settings/roles" : `/settings/roles?error=${result.error.code}`);
}

export default async function RolesPage({ searchParams }: PageProps<"/settings/roles">) {
  const ctx = await requireInternal("roles.manage");
  const t = await getTranslations("settings.roles");
  const tErrors = await getTranslations("errors");
  const c = copy[resolveLocale(await getLocale())];
  const { error } = await searchParams;
  const orgId = ctx.org?.id ?? "";

  const supabase = await createSupabaseServerClient();
  const [{ data: roles }, { data: grants }, { data: permissions }] = await Promise.all([
    supabase
      .from("roles")
      .select("id, name, scope, is_system")
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .order("is_system", { ascending: false })
      .order("name"),
    supabase
      .from("role_permissions")
      .select("role_id, permission_code")
      .eq("organization_id", orgId)
      .eq("is_active", true),
    supabase.from("permissions").select("code, description, scope"),
  ]);

  const grantedByRole = new Map<string, string[]>();
  for (const row of grants ?? []) {
    grantedByRole.set(row.role_id, [
      ...(grantedByRole.get(row.role_id) ?? []),
      row.permission_code,
    ]);
  }
  const errorText =
    typeof error === "string" && ERROR_CODES.has(error) ? tErrors(error as ErrorCode) : undefined;

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">
          {t("title")}
        </h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
      </section>

      {errorText ? (
        <p role="alert" className="text-sm text-destructive">
          {errorText}
        </p>
      ) : null}

      <section className="rounded-lg border border-border bg-surface p-6">
        <h2 className="mb-4 text-lg font-bold text-fg">{t("new")}</h2>
        <form action={createRoleAction} className="flex flex-col gap-4">
          <div className="flex max-w-sm flex-col gap-2">
            <Label htmlFor="role-name">{t("name")}</Label>
            <Input id="role-name" name="name" required maxLength={80} className="h-11" />
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium text-fg">{c.scope}</legend>
            {(["internal", "client"] as const).map((scope) => (
              <label key={scope} className="flex min-h-11 items-center gap-3 text-sm text-fg">
                <input
                  type="radio"
                  name="scope"
                  value={scope}
                  defaultChecked={scope === "internal"}
                  className="size-4 accent-primary"
                />
                {c[scope]}
              </label>
            ))}
          </fieldset>
          <Button
            type="submit"
            className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
          >
            {c.create}
          </Button>
        </form>
      </section>

      {(roles ?? []).map((role) => (
        <section
          key={role.id}
          aria-labelledby={`role-${role.id}`}
          className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-6"
        >
          <div className="flex flex-wrap items-center gap-3">
            <h2 id={`role-${role.id}`} className="text-lg font-bold text-fg">
              {role.name}
            </h2>
            <Badge variant="outline">{role.scope === "client" ? c.client : c.internal}</Badge>
            {role.is_system ? <Badge variant="secondary">{t("system")}</Badge> : null}
          </div>
          <RolePermissionsForm
            roleId={role.id}
            scope={role.scope}
            permissions={permissions ?? []}
            granted={grantedByRole.get(role.id) ?? []}
            labels={{ legend: t("permissions"), save: c.save, saved: t("saved") }}
            action={saveRolePermissions}
          />
          {role.is_system ? null : (
            <form action={deactivateRoleAction}>
              <input type="hidden" name="roleId" value={role.id} />
              <Button type="submit" variant="outline" className="h-11">
                {c.deactivate}
              </Button>
            </form>
          )}
        </section>
      ))}
    </div>
  );
}
