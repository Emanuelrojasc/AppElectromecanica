import { defineCopy, type Locale } from "@/i18n/locale";
import { ASSIGNED_NOTE_PREFIX, complaintStatusLabel } from "@/lib/quality/labels";
import type { ComplaintStatus } from "@/lib/validation/quality";

const copy = defineCopy({
  es: {
    title: "Línea de tiempo",
    filed: "Reclamo presentado",
    assigned: "Asignado a",
    unassigned: "Asignación retirada",
    unknown: "usuario",
    by: "por",
  },
  en: {
    title: "Timeline",
    filed: "Complaint filed",
    assigned: "Assigned to",
    unassigned: "Assignment removed",
    unknown: "user",
    by: "by",
  },
});

export type ComplaintEvent = {
  id: string;
  note: string | null;
  fromStatus: ComplaintStatus | null;
  toStatus: ComplaintStatus | null;
  createdAt: string;
  actorName: string | null;
};

type ComplaintTimelineProps = {
  locale: Locale;
  createdAt: string;
  events: ComplaintEvent[];
  /** Nombre por id de usuario, para las asignaciones. */
  names: Map<string, string>;
};

/** Eventos del reclamo en orden: presentación, asignaciones, cambios de estado y notas. */
export function ComplaintTimeline({ locale, createdAt, events, names }: ComplaintTimelineProps) {
  const c = copy[locale];
  const dateTime = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Costa_Rica",
  });
  const status = (value: ComplaintStatus | null) =>
    value ? complaintStatusLabel[value][locale] : "";

  const describe = (event: ComplaintEvent): { title: string; note: string | null } => {
    if (event.note?.startsWith(ASSIGNED_NOTE_PREFIX)) {
      const userId = event.note.slice(ASSIGNED_NOTE_PREFIX.length);
      return {
        title: userId ? `${c.assigned} ${names.get(userId) ?? c.unknown}` : c.unassigned,
        note: null,
      };
    }
    if (event.fromStatus && event.toStatus && event.fromStatus !== event.toStatus) {
      return { title: `${status(event.fromStatus)} → ${status(event.toStatus)}`, note: event.note };
    }
    return { title: event.note ?? status(event.toStatus), note: null };
  };

  return (
    <section aria-labelledby="timeline-title" className="flex flex-col gap-3">
      <h2 id="timeline-title" className="text-lg font-bold text-fg">
        {c.title}
      </h2>
      <ol aria-label={c.title} className="flex flex-col gap-3 border-l border-border pl-4">
        <li className="flex flex-col gap-1">
          <span className="text-sm font-semibold text-fg">{c.filed}</span>
          <span className="text-xs tabular-nums text-fg-muted">
            {dateTime.format(new Date(createdAt))}
          </span>
        </li>
        {events.map((event) => {
          const { title, note } = describe(event);
          return (
            <li key={event.id} className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-fg">{title}</span>
              {note ? <span className="text-sm text-fg">{note}</span> : null}
              <span className="text-xs tabular-nums text-fg-muted">
                {dateTime.format(new Date(event.createdAt))}
                {event.actorName ? ` · ${c.by} ${event.actorName}` : ""}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
