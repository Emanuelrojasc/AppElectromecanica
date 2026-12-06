import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { ClientRelatedLists } from "@/components/clients/client-related-lists";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import type { ErrorCode } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CLIENT_FIELD_MESSAGES } from "@/lib/validation/clients";
import { createClient, deactivateClient, updateClient } from "@/server/clients/actions";

const copy = defineCopy({
  es: {
    eyebrow: "CLIENTE",
    newTitle: "Nuevo cliente.",
    back: "Volver a clientes",
    tradeName: "Nombre comercial",
    legalName: "Razón social",
    idType: "Tipo de identificación",
    idNumber: "Identificación",
    phone: "Teléfono",
    billingEmail: "Correo de facturación",
    preferredLocale: "Idioma de los documentos",
    save: "Guardar cliente",
    saved: "Cliente guardado.",
    deactivate: "Desactivar cliente",
    duplicate: "Ya existe un cliente con esa identificación.",
    sites: "Sedes",
    contacts: "Contactos",
    noSites: "Este cliente no tiene sedes.",
    noContacts: "Este cliente no tiene contactos.",
    primary: "Principal",
    fisica: "Cédula física",
    juridica: "Cédula jurídica",
    dimex: "DIMEX",
    nite: "NITE",
    es: "Español",
    en: "Inglés",
  },
  en: {
    eyebrow: "CLIENT",
    newTitle: "New client.",
    back: "Back to clients",
    tradeName: "Trade name",
    legalName: "Legal name",
    idType: "Identification type",
    idNumber: "Identification",
    phone: "Phone",
    billingEmail: "Billing email",
    preferredLocale: "Document language",
    save: "Save client",
    saved: "Client saved.",
    deactivate: "Deactivate client",
    duplicate: "A client with that identification already exists.",
    sites: "Sites",
    contacts: "Contacts",
    noSites: "This client has no sites.",
    noContacts: "This client has no contacts.",
    primary: "Primary",
    fisica: "Physical ID",
    juridica: "Legal ID",
    dimex: "DIMEX",
    nite: "NITE",
    es: "Spanish",
    en: "English",
  },
});

const TEXT_FIELDS = [
  { name: "tradeName", type: "text", column: "trade_name" },
  { name: "legalName", type: "text", column: "legal_name" },
  { name: "idNumber", type: "text", column: "id_number" },
  { name: "phone", type: "tel", column: "phone" },
  { name: "billingEmail", type: "email", column: "billing_email" },
] as const;
const SELECT_FIELDS = [
  { name: "idType", column: "id_type", options: ["juridica", "fisica", "dimex", "nite"] },
  { name: "preferredLocale", column: "preferred_locale", options: ["es", "en"] },
] as const;
const ERROR_CODES = new Set(["VALIDATION_FAILED", "NOT_FOUND", "FORBIDDEN", "INTERNAL"]);

async function saveAction(formData: FormData) {
  "use server";
  const id = String(formData.get("clientId") ?? "new");
  const result = id === "new" ? await createClient(formData) : await updateClient(id, formData);
  const createdId = result.ok ? (result.data as { id?: string } | undefined)?.id : undefined;
  if (result.ok) redirect(`/clients/${createdId ?? id}?saved=1`);
  const query = new URLSearchParams({ error: result.error.code });
  for (const [field, message] of Object.entries(result.error.fields ?? {})) {
    query.set(`f.${field}`, message);
  }
  redirect(`/clients/${id}?${query.toString()}`);
}

async function deactivateAction(formData: FormData) {
  "use server";
  const clientId = String(formData.get("clientId") ?? "");
  const result = await deactivateClient(clientId);
  redirect(result.ok ? "/clients" : `/clients/${clientId}?error=${result.error.code}`);
}

export default async function ClientPage({ params, searchParams }: PageProps<"/clients/[id]">) {
  const { id } = await params;
  const isNew = id === "new";
  const ctx = await requireInternal(isNew ? "clients.edit" : "clients.view");
  if (!isNew && !z.uuid().safeParse(id).success) notFound();
  const canEdit = ctx.can("clients.edit");
  const c = copy[resolveLocale(await getLocale())];
  const tErrors = await getTranslations("errors");
  const query = await searchParams;

  const supabase = await createSupabaseServerClient();
  const [{ data: client }, { data: sites }, { data: contacts }] = isNew
    ? [{ data: null }, { data: [] }, { data: [] }]
    : await Promise.all([
        supabase.from("clients").select("*").eq("id", id).eq("is_active", true).maybeSingle(),
        supabase
          .from("client_sites")
          .select("id, name, province, canton, district, address")
          .eq("client_id", id)
          .eq("is_active", true)
          .order("name"),
        supabase
          .from("client_contacts")
          .select("id, name, position, email, phone, is_primary")
          .eq("client_id", id)
          .eq("is_active", true)
          .order("name"),
      ]);
  if (!isNew && !client) notFound();

  const fieldError = (name: string) => {
    const message = query[`f.${name}`];
    return typeof message === "string" && CLIENT_FIELD_MESSAGES.has(message) ? message : undefined;
  };
  const error = query.error;
  const errorText =
    error === "CONFLICT"
      ? c.duplicate
      : typeof error === "string" && ERROR_CODES.has(error)
        ? tErrors(error as ErrorCode)
        : undefined;

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <Link href="/clients" className="text-sm text-link hover:underline">
          {c.back}
        </Link>
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">
          {client ? `${client.trade_name}.` : c.newTitle}
        </h1>
      </section>

      <form
        action={saveAction}
        className="flex max-w-3xl flex-col gap-4 rounded-lg border border-border bg-surface p-6"
      >
        {query.saved === "1" ? (
          <p role="status" className="text-sm text-success">
            {c.saved}
          </p>
        ) : null}
        {errorText ? (
          <p role="alert" className="text-sm text-destructive">
            {errorText}
          </p>
        ) : null}
        <input type="hidden" name="clientId" value={isNew ? "new" : id} />
        <fieldset disabled={!canEdit} className="grid gap-4 md:grid-cols-2">
          {SELECT_FIELDS.map((field) => (
            <div key={field.name} className="flex flex-col gap-2">
              <Label htmlFor={field.name}>{c[field.name]}</Label>
              <select
                id={field.name}
                name={field.name}
                defaultValue={client?.[field.column] ?? field.options[0]}
                className="h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg"
              >
                {field.options.map((option) => (
                  <option key={option} value={option}>
                    {c[option]}
                  </option>
                ))}
              </select>
            </div>
          ))}
          {TEXT_FIELDS.map((field) => {
            const message = fieldError(field.name);
            return (
              <div key={field.name} className="flex flex-col gap-2">
                <Label htmlFor={field.name}>{c[field.name]}</Label>
                <Input
                  id={field.name}
                  name={field.name}
                  type={field.type}
                  defaultValue={client?.[field.column] ?? ""}
                  className="h-11"
                  aria-invalid={message ? true : undefined}
                  aria-describedby={message ? `${field.name}-error` : undefined}
                />
                {message ? (
                  <p id={`${field.name}-error`} className="text-sm text-destructive">
                    {message}
                  </p>
                ) : null}
              </div>
            );
          })}
        </fieldset>
        {canEdit ? (
          <Button
            type="submit"
            className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
          >
            {c.save}
          </Button>
        ) : null}
      </form>

      {client && canEdit ? (
        <form action={deactivateAction}>
          <input type="hidden" name="clientId" value={client.id} />
          <Button type="submit" variant="outline" className="h-11">
            {c.deactivate}
          </Button>
        </form>
      ) : null}

      {client ? (
        <ClientRelatedLists
          sites={sites ?? []}
          contacts={contacts ?? []}
          labels={{
            sites: c.sites,
            contacts: c.contacts,
            noSites: c.noSites,
            noContacts: c.noContacts,
            primary: c.primary,
          }}
        />
      ) : null}
    </div>
  );
}
