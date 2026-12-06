import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import type { ErrorCode } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { inviteUser, setMembershipStatus } from "@/server/users/invite";

const copy = defineCopy({
  es: {
    eyebrow: "CONFIGURACIÓN",
    lead: "Invite personas a su organización y administre su acceso.",
    members: "Miembros",
    name: "Nombre",
    roles: "Roles",
    status: "Estado",
    actions: "Acciones",
    active: "Activo",
    suspended: "Suspendido",
    suspend: "Suspender",
    reactivate: "Reactivar",
  },
  en: {
    eyebrow: "SETTINGS",
    lead: "Invite people to your organization and manage their access.",
    members: "Members",
    name: "Name",
    roles: "Roles",
    status: "Status",
    actions: "Actions",
    active: "Active",
    suspended: "Suspended",
    suspend: "Suspend",
    reactivate: "Reactivate",
  },
});

const ERROR_CODES = new Set<string>([
  "VALIDATION_FAILED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "RATE_LIMITED",
  "INTERNAL",
]);

async function inviteAction(formData: FormData) {
  "use server";
  const result = await inviteUser(null, formData);
  redirect(result?.ok ? "/settings/users?sent=1" : `/settings/users?error=${result?.error.code}`);
}

async function statusAction(formData: FormData) {
  "use server";
  const status = formData.get("status") === "suspended" ? "suspended" : "active";
  const result = await setMembershipStatus(String(formData.get("membershipId") ?? ""), status);
  redirect(result.ok ? "/settings/users" : `/settings/users?error=${result.error.code}`);
}

export default async function UsersPage({ searchParams }: PageProps<"/settings/users">) {
  const ctx = await requireInternal("users.manage");
  const t = await getTranslations("settings.users");
  const tErrors = await getTranslations("errors");
  const c = copy[resolveLocale(await getLocale())];
  const { sent, error } = await searchParams;
  const orgId = ctx.org?.id ?? "";

  const supabase = await createSupabaseServerClient();
  const [{ data: members }, { data: userRoles }, { data: roles }] = await Promise.all([
    supabase
      .from("organization_memberships")
      .select(
        "id, user_id, status, profiles!organization_memberships_user_id_fkey(full_name, email)",
      )
      .eq("organization_id", orgId)
      .order("created_at"),
    supabase
      .from("user_roles")
      .select("user_id, roles!user_roles_organization_id_role_id_fkey(name)")
      .eq("organization_id", orgId)
      .eq("is_active", true),
    supabase
      .from("roles")
      .select("id, name")
      .eq("organization_id", orgId)
      .eq("scope", "internal")
      .eq("is_active", true)
      .order("name"),
  ]);

  const rolesByUser = new Map<string, string[]>();
  for (const row of userRoles ?? []) {
    rolesByUser.set(row.user_id, [...(rolesByUser.get(row.user_id) ?? []), row.roles.name]);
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

      <section className="rounded-lg border border-border bg-surface p-6">
        <h2 className="mb-4 text-lg font-bold text-fg">{t("invite")}</h2>
        {sent === "1" ? (
          <p role="status" className="mb-4 text-sm text-success">
            {t("sent")}
          </p>
        ) : null}
        {errorText ? (
          <p role="alert" className="mb-4 text-sm text-destructive">
            {errorText}
          </p>
        ) : null}
        <form action={inviteAction} className="flex flex-col gap-4">
          <div className="flex max-w-sm flex-col gap-2">
            <Label htmlFor="invite-email">{t("email")}</Label>
            <Input id="invite-email" name="email" type="email" required className="h-11" />
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium text-fg">{t("role")}</legend>
            {(roles ?? []).map((role) => (
              <div key={role.id} className="flex min-h-11 items-center gap-3">
                <Checkbox id={`role-${role.id}`} name="roleIds" value={role.id} />
                <Label htmlFor={`role-${role.id}`}>{role.name}</Label>
              </div>
            ))}
          </fieldset>
          <Button
            type="submit"
            className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
          >
            {t("send")}
          </Button>
        </form>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-bold text-fg">{c.members}</h2>
        {!members || members.length === 0 ? (
          <p className="text-sm text-fg-muted">{t("empty")}</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-fg-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">{c.name}</th>
                  <th className="px-4 py-3 font-semibold">{t("email")}</th>
                  <th className="px-4 py-3 font-semibold">{c.roles}</th>
                  <th className="px-4 py-3 font-semibold">{c.status}</th>
                  <th className="px-4 py-3 font-semibold">{c.actions}</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const active = m.status === "active";
                  return (
                    <tr key={m.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 text-fg">{m.profiles.full_name || "—"}</td>
                      <td className="px-4 py-3 text-fg">{m.profiles.email}</td>
                      <td className="px-4 py-3 text-fg">
                        {(rolesByUser.get(m.user_id) ?? []).join(", ") || "—"}
                      </td>
                      <td className="px-4 py-3 text-fg">{active ? c.active : c.suspended}</td>
                      <td className="px-4 py-3">
                        {m.user_id === ctx.user.id ? null : (
                          <form action={statusAction}>
                            <input type="hidden" name="membershipId" value={m.id} />
                            <input
                              type="hidden"
                              name="status"
                              value={active ? "suspended" : "active"}
                            />
                            <Button type="submit" variant="outline" className="h-11">
                              {active ? c.suspend : c.reactivate}
                            </Button>
                          </form>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
