import { CheckCircle2Icon, FileTextIcon } from "lucide-react";
import { defineCopy } from "@/i18n/locale";
import type { ReceptionDecision } from "@/lib/validation/receptions";

const copy = defineCopy({
  es: {
    done: "Recepción registrada.",
    decisions: {
      accepted: "Aceptado",
      accepted_with_notes: "Aceptado con observaciones",
      rejected: "Rechazado",
    },
    by: "Recibe",
    report: "Ver informe",
  },
  en: {
    done: "Acceptance recorded.",
    decisions: {
      accepted: "Accepted",
      accepted_with_notes: "Accepted with notes",
      rejected: "Rejected",
    },
    by: "Received by",
    report: "View report",
  },
});

export type ReceptionInfo = {
  decision: ReceptionDecision;
  signer: string | null;
  comment: string | null;
  signedAt: string;
};

type ReceptionSummaryProps = { orderId: string; reception: ReceptionInfo; locale: "es" | "en" };

/** Resumen de una recepción ya registrada, con enlace al informe. */
export function ReceptionSummary({ orderId, reception, locale }: ReceptionSummaryProps) {
  const c = copy[locale];
  const date = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Costa_Rica",
  }).format(new Date(reception.signedAt));
  return (
    <div className="flex flex-col gap-3">
      <p className="flex items-center gap-2 text-base font-semibold text-success-fg">
        <CheckCircle2Icon aria-hidden="true" className="size-5" />
        {c.done}
      </p>
      <p className="text-base text-fg">{c.decisions[reception.decision]}</p>
      {reception.comment ? <p className="text-sm text-fg">{reception.comment}</p> : null}
      <p className="text-sm text-fg-muted">
        {reception.signer ? `${c.by}: ${reception.signer} · ` : ""}
        {date}
      </p>
      <a
        href={`/api/v1/orders/${orderId}/report`}
        className="inline-flex h-11 w-fit items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold text-link"
      >
        <FileTextIcon aria-hidden="true" className="size-4" />
        {c.report}
      </a>
    </div>
  );
}
