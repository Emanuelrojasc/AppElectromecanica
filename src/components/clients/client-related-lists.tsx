import { getLocale } from "next-intl/server";
import { ContactForm, type ContactFormLabels } from "@/components/clients/contact-form";
import { SiteForm, type SiteFormLabels } from "@/components/clients/site-form";
import { Badge } from "@/components/ui/badge";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import type { Result } from "@/lib/result";
import type { ContactInput, SiteInput } from "@/lib/validation/sites";

type Site = {
  id: string;
  name: string;
  canton: string;
  district: string;
  address: string | null;
};

type Contact = {
  id: string;
  name: string;
  position: string | null;
  email: string | null;
  phone: string | null;
  is_primary: boolean;
};

type ClientRelatedListsProps = {
  sites: Site[];
  contacts: Contact[];
  /** Sin acciones (usuario sin clients.edit) no se muestran los formularios. */
  siteAction?: (input: SiteInput) => Promise<Result<unknown>>;
  contactAction?: (input: ContactInput) => Promise<Result<unknown>>;
};

const copy = defineCopy({
  es: {
    sites: "Sedes",
    contacts: "Contactos",
    noSites: "Este cliente no tiene sedes.",
    noContacts: "Este cliente no tiene contactos.",
    primary: "Principal",
    site: {
      title: "Nueva sede",
      name: "Nombre de la sede",
      province: "Provincia",
      canton: "Cantón",
      district: "Distrito",
      address: "Dirección",
      latitude: "Latitud",
      longitude: "Longitud",
      save: "Guardar sede",
      saved: "Sede guardada.",
    } satisfies SiteFormLabels,
    contact: {
      title: "Nuevo contacto",
      name: "Nombre del contacto",
      position: "Puesto",
      email: "Correo del contacto",
      phone: "Teléfono del contacto",
      isPrimary: "Contacto principal",
      receivesReports: "Recibe informes",
      save: "Guardar contacto",
      saved: "Contacto guardado.",
    } satisfies ContactFormLabels,
  },
  en: {
    sites: "Sites",
    contacts: "Contacts",
    noSites: "This client has no sites.",
    noContacts: "This client has no contacts.",
    primary: "Primary",
    site: {
      title: "New site",
      name: "Site name",
      province: "Province",
      canton: "Canton",
      district: "District",
      address: "Address",
      latitude: "Latitude",
      longitude: "Longitude",
      save: "Save site",
      saved: "Site saved.",
    },
    contact: {
      title: "New contact",
      name: "Contact name",
      position: "Position",
      email: "Contact email",
      phone: "Contact phone",
      isPrimary: "Primary contact",
      receivesReports: "Receives reports",
      save: "Save contact",
      saved: "Contact saved.",
    },
  },
});

/** Listas "Sedes" y "Contactos" del detalle de un cliente, con sus formularios de alta. */
export async function ClientRelatedLists({
  sites,
  contacts,
  siteAction,
  contactAction,
}: ClientRelatedListsProps) {
  const c = copy[resolveLocale(await getLocale())];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section aria-labelledby="sites-heading" className="flex flex-col gap-3">
        <h2 id="sites-heading" className="text-lg font-bold text-fg">
          {c.sites}
        </h2>
        {sites.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {sites.map((site) => (
              <li key={site.id} className="rounded-lg border border-border bg-surface p-4 text-sm">
                <p className="font-medium text-fg">{site.name}</p>
                <p className="text-fg-muted">
                  {[site.district, site.canton, site.address].filter(Boolean).join(", ")}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fg-muted">{c.noSites}</p>
        )}
        {siteAction ? <SiteForm labels={c.site} action={siteAction} /> : null}
      </section>
      <section aria-labelledby="contacts-heading" className="flex flex-col gap-3">
        <h2 id="contacts-heading" className="text-lg font-bold text-fg">
          {c.contacts}
        </h2>
        {contacts.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {contacts.map((contact) => (
              <li
                key={contact.id}
                className="rounded-lg border border-border bg-surface p-4 text-sm"
              >
                <p className="flex items-center gap-2 font-medium text-fg">
                  {contact.name}
                  {contact.is_primary ? <Badge variant="secondary">{c.primary}</Badge> : null}
                </p>
                <p className="text-fg-muted">
                  {[contact.position, contact.email, contact.phone].filter(Boolean).join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fg-muted">{c.noContacts}</p>
        )}
        {contactAction ? <ContactForm labels={c.contact} action={contactAction} /> : null}
      </section>
    </div>
  );
}
