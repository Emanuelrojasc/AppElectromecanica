import { Badge } from "@/components/ui/badge";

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
  labels: {
    sites: string;
    contacts: string;
    noSites: string;
    noContacts: string;
    primary: string;
  };
};

/** Listas "Sedes" y "Contactos" del detalle de un cliente (los formularios llegan en el paso 22). */
export function ClientRelatedLists({ sites, contacts, labels }: ClientRelatedListsProps) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-fg">{labels.sites}</h2>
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
          <p className="text-sm text-fg-muted">{labels.noSites}</p>
        )}
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-fg">{labels.contacts}</h2>
        {contacts.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {contacts.map((contact) => (
              <li
                key={contact.id}
                className="rounded-lg border border-border bg-surface p-4 text-sm"
              >
                <p className="flex items-center gap-2 font-medium text-fg">
                  {contact.name}
                  {contact.is_primary ? <Badge variant="secondary">{labels.primary}</Badge> : null}
                </p>
                <p className="text-fg-muted">
                  {[contact.position, contact.email, contact.phone].filter(Boolean).join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fg-muted">{labels.noContacts}</p>
        )}
      </section>
    </div>
  );
}
