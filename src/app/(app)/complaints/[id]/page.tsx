import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { ComplaintTimeline } from "@/components/quality/complaint-timeline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import { complaintCategoryLabel, complaintStatusLabel } from "@/lib/quality/labels";
import type { Result } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { COMPLAINT_STATUSES, type ComplaintCategory } from "@/lib/validation/quality";
import { assignComplaint, changeComplaintStatus } from "@/server/quality/actions";

const copy = defineCopy({
  es: {
    back: "Volver a reclamos",
    eyebrow: "RECLAMO",
    client: "Cliente",
    order: "Orden",
    category: "Categoría",
    due: "Vence",
    assignee: "Asignado a",
    nobody: "Sin asignar",
    assignTo: "Asignar a",
    choose: "Elija a una persona",
    assign: "Asignar",
    status: "Estado",
    note: "Nota (opcional)",
    change: "Cambiar estado",
    savedAssign: "Reclamo asignado.",
    savedStatus: "Estado actualizado.",
    failed: "No se pudo guardar. Revise los datos.",
  },
  en: {
    back: "Back to complaints",
    eyebrow: "COMPLAINT",
    client: "Client",
    order: "Order",
    category: "Category",
    due: "Due",
    assignee: "Assigned to",
    nobody: "Unassigned",
    assignTo: "Assign to",
    choose: "Choose a person",
    assign: "Assign",
    status: "Status",
    note: "Note (optional)",
    change: "Change status",
    savedAssign: "Complaint assigned.",
    savedStatus: "Status updated.",
    failed: "It could not be saved. Check the data.",
  },
});

const path = (id: string) => `/complaints/${id}`;
const text = (formData: FormData, name: string) => String(formData.get(name) ?? "");
const selectClass = "h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg";

function back(id: string, form: string, result: Result<unknown>): never {
  if (result.ok) redirect(`${path(id)}?saved=${form}`);
  const message = Object.values(result.error.fields ?? {})[0] ?? result.error.message;
  redirect(`${path(id)}?${new URLSearchParams({ error: result.error.code, form, msg: message })}`);
}

async function assignAction(id: string, formData: FormData) {
  "use server";
  back(id, "assign", await assignComplaint(id, text(formData, "userId")));
}

async function statusAction(id: string, formData: FormData) {
  "use server";
  back(
    id,
    "status",
    await changeComplaintStatus(id, text(formData, "status"), text(formData, "note")),
  );
}

export default async function ComplaintPage({
  params,
  searchParams,
}: PageProps<"/complaints/[id]">) {
  const ctx = await requireInternal("complaints.manage");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const query = await searchParams;
  const param = (name: string) => [query[name]].flat()[0];

  const supabase = await createSupabaseServerClient();
  const { data: complaint } = await supabase
    .from("service_complaints")
    .select(
      "id, folio, category, description, status, due_at, created_at, assigned_to, clients(trade_name), work_orders(number)",
    )
    .eq("id", id)
    .eq("organization_id", ctx.org?.id ?? "")
    .maybeSingle();
  if (!complaint) notFound();

  const [{ data: events }, { data: people }] = await Promise.all([
    supabase
      .from("complaint_events")
      .select(
        "id, note, from_status, to_status, created_at, profiles!complaint_events_actor_id_fkey(full_name)",
      )
      .eq("complaint_id", complaint.id)
      .order("created_at"),
    supabase
      .from("profiles")
      .select("id, full_name")
      .eq("user_type", "internal")
      .order("full_name"),
  ]);
  const names = new Map((people ?? []).map((p) => [p.id, p.full_name]));
  const dateTime = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Costa_Rica",
  });
  const saved = param("saved");
  const failedForm = param("error") ? param("form") : undefined;
  const alert = (form: string) =>
    failedForm === form ? (
      <p role="alert" className="text-sm text-destructive">
        {param("msg") ?? c.failed}
      </p>
    ) : null;

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <Link href="/complaints" className="text-sm text-link hover:underline">
          {c.back}
        </Link>
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg tabular-nums lg:text-[2rem]">
            {complaint.folio}.
          </h1>
          <Badge variant="outline">{complaintStatusLabel[complaint.status][locale]}</Badge>
        </div>
        <p className="max-w-prose text-base text-fg">{complaint.description}</p>
        {saved === "assign" || saved === "status" ? (
          <p role="status" className="text-sm text-success">
            {saved === "assign" ? c.savedAssign : c.savedStatus}
          </p>
        ) : null}
      </section>

      <dl className="grid grid-cols-2 gap-4 rounded-lg border border-border bg-surface p-4 text-sm md:grid-cols-5">
        {[
          [c.client, complaint.clients?.trade_name ?? ""],
          [c.order, complaint.work_orders?.number ?? ""],
          [c.category, complaintCategoryLabel[complaint.category as ComplaintCategory][locale]],
          [c.due, dateTime.format(new Date(complaint.due_at))],
          [c.assignee, complaint.assigned_to ? (names.get(complaint.assigned_to) ?? "") : c.nobody],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col gap-1">
            <dt className="text-fg-muted">{label}</dt>
            <dd className="text-fg">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 md:grid-cols-2">
        <form
          action={assignAction.bind(null, complaint.id)}
          aria-label={c.assign}
          className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4"
        >
          <Label htmlFor="complaint-assignee">{c.assignTo}</Label>
          <select
            id="complaint-assignee"
            name="userId"
            defaultValue={complaint.assigned_to ?? ""}
            className={selectClass}
          >
            <option value="" disabled>
              {c.choose}
            </option>
            {(people ?? []).map((person) => (
              <option key={person.id} value={person.id}>
                {person.full_name}
              </option>
            ))}
          </select>
          {alert("assign")}
          <Button type="submit" variant="outline" className="h-11 w-fit px-6">
            {c.assign}
          </Button>
        </form>
        <form
          action={statusAction.bind(null, complaint.id)}
          aria-label={c.change}
          className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4"
        >
          <Label htmlFor="complaint-status">{c.status}</Label>
          <select
            id="complaint-status"
            name="status"
            defaultValue={complaint.status}
            className={selectClass}
          >
            {COMPLAINT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {complaintStatusLabel[status][locale]}
              </option>
            ))}
          </select>
          <Label htmlFor="complaint-note">{c.note}</Label>
          <textarea
            id="complaint-note"
            name="note"
            rows={2}
            maxLength={1000}
            className="rounded-lg border border-border bg-surface p-3 text-sm text-fg"
          />
          {alert("status")}
          <Button
            type="submit"
            className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
          >
            {c.change}
          </Button>
        </form>
      </div>

      <ComplaintTimeline
        locale={locale}
        createdAt={complaint.created_at}
        names={names}
        events={(events ?? []).map((event) => ({
          id: event.id,
          note: event.note,
          fromStatus: event.from_status,
          toStatus: event.to_status,
          createdAt: event.created_at,
          actorName: event.profiles?.full_name ?? null,
        }))}
      />
    </div>
  );
}
