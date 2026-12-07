import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { resolveLocale } from "@/i18n/locale";
import { requireClient } from "@/lib/auth/guards";
import { newFaultCopy } from "@/lib/faults/new-fault-copy";
import type { ErrorCode } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  FAULT_FIELD_MESSAGES,
  FAULT_URGENCIES,
  faultReportFormValues,
} from "@/lib/validation/faults";
import { createFaultReport } from "@/server/faults/actions";

const ERROR_CODES = new Set(["VALIDATION_FAILED", "NOT_FOUND", "FORBIDDEN", "INTERNAL"]);
const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");

async function submitAction(formData: FormData) {
  "use server";
  const input = faultReportFormValues(formData);
  const result = await createFaultReport(input);
  if (result.ok) redirect("/portal/faults/new?sent=1");
  const query = new URLSearchParams({
    site: input.siteId,
    equipment: String(input.equipmentId ?? ""),
    urgency: String(input.urgency),
    error: result.error.code,
  });
  for (const [field, message] of Object.entries(result.error.fields ?? {})) {
    query.set(`f.${field}`, message);
  }
  redirect(`/portal/faults/new?${query.toString()}`);
}

export default async function NewFaultPage({ searchParams }: PageProps<"/portal/faults/new">) {
  const ctx = await requireClient("fault_reports.create");
  const c = newFaultCopy[resolveLocale(await getLocale())];
  const tErrors = await getTranslations("errors");
  const query = await searchParams;

  const supabase = await createSupabaseServerClient();
  const clientId = ctx.profile.client_id ?? "";
  const [{ data: sites }, { data: equipment }] = await Promise.all([
    supabase
      .from("client_sites")
      .select("id, name")
      .eq("client_id", clientId)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("equipment")
      .select("id, internal_code, location_detail, site_id")
      .eq("client_id", clientId)
      .eq("is_active", true)
      .order("internal_code"),
  ]);

  const fieldError = (name: string) => {
    const message = query[`f.${name}`];
    return typeof message === "string" && FAULT_FIELD_MESSAGES.has(message) ? message : undefined;
  };
  const error = one(query.error);
  const generalError =
    ERROR_CODES.has(error) && !fieldError("description") && !fieldError("siteId")
      ? tErrors(error as ErrorCode)
      : undefined;
  const urgency = (FAULT_URGENCIES as readonly string[]).includes(one(query.urgency))
    ? one(query.urgency)
    : "medium";
  const errors = {
    siteId: fieldError("siteId"),
    equipmentId: fieldError("equipmentId"),
    description: fieldError("description"),
    urgency: fieldError("urgency"),
    photos: fieldError("photos"),
  };
  const selectClass = "h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg";
  const errorText = (id: string, message?: string) =>
    message ? (
      <p id={id} className="text-sm text-destructive">
        {message}
      </p>
    ) : null;

  return (
    <div className="flex max-w-2xl flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
        {query.sent === "1" ? (
          <p
            role="status"
            className="rounded-lg border border-border bg-surface p-4 text-sm text-success-fg"
          >
            {c.sent}
          </p>
        ) : null}
        {generalError ? (
          <p role="alert" className="text-sm text-destructive">
            {generalError}
          </p>
        ) : null}
      </section>

      <form
        action={submitAction}
        aria-label={c.title}
        className="flex flex-col gap-6 rounded-lg border border-border bg-surface p-6"
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="fault-site">{c.site}</Label>
          <select
            id="fault-site"
            name="siteId"
            required
            defaultValue={one(query.site) || (sites?.length === 1 ? sites[0]?.id : "")}
            aria-invalid={errors.siteId ? true : undefined}
            aria-describedby={errors.siteId ? "fault-site-error" : undefined}
            className={selectClass}
          >
            <option value="">{c.chooseSite}</option>
            {(sites ?? []).map((site) => (
              <option key={site.id} value={site.id}>
                {site.name}
              </option>
            ))}
          </select>
          {errorText("fault-site-error", errors.siteId)}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="fault-equipment">{c.equipment}</Label>
          <select
            id="fault-equipment"
            name="equipmentId"
            defaultValue={one(query.equipment)}
            aria-invalid={errors.equipmentId ? true : undefined}
            aria-describedby={errors.equipmentId ? "fault-equipment-error" : undefined}
            className={selectClass}
          >
            <option value="">{c.noEquipment}</option>
            {(sites ?? []).map((site) => (
              <optgroup key={site.id} label={site.name}>
                {(equipment ?? [])
                  .filter((item) => item.site_id === site.id)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.location_detail
                        ? `${item.internal_code} · ${item.location_detail}`
                        : item.internal_code}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
          {errorText("fault-equipment-error", errors.equipmentId)}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="fault-description">{c.description}</Label>
          <Textarea
            id="fault-description"
            name="description"
            rows={5}
            maxLength={2000}
            aria-invalid={errors.description ? true : undefined}
            aria-describedby={
              errors.description ? "fault-description-error" : "fault-description-hint"
            }
          />
          {errors.description ? (
            errorText("fault-description-error", errors.description)
          ) : (
            <p id="fault-description-hint" className="text-sm text-fg-muted">
              {c.descriptionHint}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="fault-urgency">{c.urgency}</Label>
          <select
            id="fault-urgency"
            name="urgency"
            defaultValue={urgency}
            aria-invalid={errors.urgency ? true : undefined}
            aria-describedby={errors.urgency ? "fault-urgency-error" : undefined}
            className={selectClass}
          >
            {FAULT_URGENCIES.map((value) => (
              <option key={value} value={value}>
                {c.urgencies[value]}
              </option>
            ))}
          </select>
          {errorText("fault-urgency-error", errors.urgency)}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="fault-photos">{c.photos}</Label>
          <input
            id="fault-photos"
            name="photos"
            type="file"
            accept="image/*"
            multiple
            aria-invalid={errors.photos ? true : undefined}
            aria-describedby={errors.photos ? "fault-photos-error" : "fault-photos-hint"}
            className="text-sm text-fg file:mr-4 file:h-11 file:rounded-lg file:border file:border-border file:bg-background file:px-4 file:text-sm file:font-semibold file:text-fg"
          />
          {errors.photos ? (
            errorText("fault-photos-error", errors.photos)
          ) : (
            <p id="fault-photos-hint" className="text-sm text-fg-muted">
              {c.photosHint}
            </p>
          )}
        </div>

        <Button
          type="submit"
          className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
        >
          {c.submit}
        </Button>
      </form>
    </div>
  );
}
