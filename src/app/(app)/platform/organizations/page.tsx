import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import type { ErrorCode } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createOrganization } from "@/server/platform/actions";

const copy = defineCopy({
  es: {
    eyebrow: "PLATAFORMA",
    title: "Organizaciones.",
    lead: "Cree organizaciones e invite a su primer administrador.",
    newOrg: "Nueva organización",
    name: "Nombre",
    slug: "Identificador (slug)",
    slugHint: "Minúsculas, números y guiones. Ejemplo: empresa-demo.",
    legalName: "Razón social",
    taxId: "Cédula jurídica",
    adminEmail: "Correo del administrador",
    create: "Crear organización",
    created: "Organización creada. Enviamos la invitación al administrador.",
    list: "Organizaciones registradas",
    empty: "Todavía no hay organizaciones.",
  },
  en: {
    eyebrow: "PLATFORM",
    title: "Organizations.",
    lead: "Create organizations and invite their first administrator.",
    newOrg: "New organization",
    name: "Name",
    slug: "Identifier (slug)",
    slugHint: "Lowercase letters, numbers and hyphens. Example: demo-company.",
    legalName: "Legal name",
    taxId: "Legal ID",
    adminEmail: "Administrator email",
    create: "Create organization",
    created: "Organization created. We sent the invitation to the administrator.",
    list: "Registered organizations",
    empty: "There are no organizations yet.",
  },
});

const ERROR_CODES = new Set([
  "VALIDATION_FAILED",
  "CONFLICT",
  "FORBIDDEN",
  "NOT_FOUND",
  "INTERNAL",
]);

async function createOrganizationAction(formData: FormData) {
  "use server";
  const result = await createOrganization(formData);
  redirect(
    result.ok
      ? "/platform/organizations?created=1"
      : `/platform/organizations?error=${result.error.code}`,
  );
}

const FIELDS = [
  { name: "name", type: "text", required: true },
  { name: "slug", type: "text", required: true },
  { name: "legalName", type: "text", required: false },
  { name: "taxId", type: "text", required: false },
  { name: "adminEmail", type: "email", required: true },
] as const;

export default async function PlatformOrganizationsPage({
  searchParams,
}: PageProps<"/platform/organizations">) {
  const ctx = await requireInternal();
  if (!ctx.profile.is_platform_admin) notFound();

  const c = copy[resolveLocale(await getLocale())];
  const tErrors = await getTranslations("errors");
  const { created, error } = await searchParams;

  const supabase = await createSupabaseServerClient();
  const { data: organizations } = await supabase
    .from("organizations")
    .select("id, name, slug")
    .order("name");

  const errorText =
    typeof error === "string" && ERROR_CODES.has(error) ? tErrors(error as ErrorCode) : undefined;

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
      </section>

      <section className="rounded-lg border border-border bg-surface p-6">
        <h2 className="mb-4 text-lg font-bold text-fg">{c.newOrg}</h2>
        {created === "1" ? (
          <p role="status" className="mb-4 text-sm text-success">
            {c.created}
          </p>
        ) : null}
        {errorText ? (
          <p role="alert" className="mb-4 text-sm text-destructive">
            {errorText}
          </p>
        ) : null}
        <form action={createOrganizationAction} className="grid max-w-2xl gap-4 md:grid-cols-2">
          {FIELDS.map((field) => (
            <div key={field.name} className="flex flex-col gap-2">
              <Label htmlFor={`org-${field.name}`}>{c[field.name]}</Label>
              <Input
                id={`org-${field.name}`}
                name={field.name}
                type={field.type}
                required={field.required}
                aria-describedby={field.name === "slug" ? "org-slug-hint" : undefined}
                className="h-11"
              />
              {field.name === "slug" ? (
                <p id="org-slug-hint" className="text-xs text-fg-muted">
                  {c.slugHint}
                </p>
              ) : null}
            </div>
          ))}
          <Button
            type="submit"
            className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90 md:col-span-2"
          >
            {c.create}
          </Button>
        </form>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-bold text-fg">{c.list}</h2>
        {!organizations || organizations.length === 0 ? (
          <p className="text-sm text-fg-muted">{c.empty}</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-fg-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">{c.name}</th>
                  <th className="px-4 py-3 font-semibold">{c.slug}</th>
                </tr>
              </thead>
              <tbody>
                {organizations.map((org) => (
                  <tr key={org.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 text-fg">{org.name}</td>
                    <td className="px-4 py-3 font-mono text-fg-muted">{org.slug}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
