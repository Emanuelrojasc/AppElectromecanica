import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export type ScopePickerLabels = {
  client: string;
  site: string;
  chooseClient: string;
  chooseSite: string;
  next: string;
  noSites: string;
};

type ScopePickerProps = {
  labels: ScopePickerLabels;
  clients: { id: string; trade_name: string }[];
  sites: { id: string; name: string }[];
  clientId: string;
  siteId: string;
  kind: string;
  faultReportId: string;
};

/** Cliente y sede de la orden por GET (`?client=`, `?site=`): sin JavaScript, guiado por la URL. */
export function ScopePicker({
  labels,
  clients,
  sites,
  clientId,
  siteId,
  kind,
  faultReportId,
}: ScopePickerProps) {
  const selectClass = "h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg";
  return (
    <form method="get" className="flex flex-wrap items-end gap-4">
      <input type="hidden" name="kind" value={kind} />
      {faultReportId ? <input type="hidden" name="fault" value={faultReportId} /> : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor="scope-client">{labels.client}</Label>
        <select id="scope-client" name="client" defaultValue={clientId} className={selectClass}>
          <option value="">{labels.chooseClient}</option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.trade_name}
            </option>
          ))}
        </select>
      </div>
      {clientId ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="scope-site">{labels.site}</Label>
          {sites.length === 0 ? (
            <p className="text-sm text-fg-muted">{labels.noSites}</p>
          ) : (
            <select id="scope-site" name="site" defaultValue={siteId} className={selectClass}>
              <option value="">{labels.chooseSite}</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </select>
          )}
        </div>
      ) : null}
      <Button type="submit" variant="outline" className="h-11 px-6">
        {labels.next}
      </Button>
    </form>
  );
}
