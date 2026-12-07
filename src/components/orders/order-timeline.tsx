export type TimelineEntry = {
  id: string;
  /** "Programada → Cancelada" (o solo el destino si no hay estado de origen). */
  change: string;
  date: string;
  note: string | null;
};

/** Línea de tiempo de la orden desde work_order_status_history, más antiguo primero. */
export function OrderTimeline({
  entries,
  labels,
}: {
  entries: TimelineEntry[];
  labels: { title: string; empty: string };
}) {
  return (
    <section aria-labelledby="timeline-heading" className="flex flex-col gap-3">
      <h2 id="timeline-heading" className="text-lg font-bold text-fg">
        {labels.title}
      </h2>
      {entries.length === 0 ? <p className="text-sm text-fg-muted">{labels.empty}</p> : null}
      <ol className="flex flex-col gap-3 border-l border-border pl-4">
        {entries.map((entry) => (
          <li key={entry.id} className="flex flex-col gap-1">
            <p className="text-sm font-semibold text-fg">{entry.change}</p>
            <p className="text-xs text-fg-muted tabular-nums">{entry.date}</p>
            {entry.note ? <p className="text-sm text-fg">{entry.note}</p> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
