import { TriangleAlert } from "lucide-react";

export type ExampleBannerLabels = {
  /** "EJEMPLO – NO APROBADO. Este procedimiento es una referencia; …" */
  text: string;
  /** "No se puede usar en órdenes." */
  notUsable: string;
};

type ExampleBannerProps = {
  labels: ExampleBannerLabels;
  /** false cuando la organización no permite procedimientos de ejemplo en órdenes. */
  usable: boolean;
};

/** Aviso de procedimiento de ejemplo: borde de advertencia, icono y texto (nunca solo color). */
export function ExampleBanner({ labels, usable }: ExampleBannerProps) {
  return (
    <div
      role="note"
      className="flex max-w-3xl items-start gap-3 rounded-lg border border-warning bg-surface p-4 text-warning-fg"
    >
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div className="flex flex-col gap-1 text-sm">
        <p className="font-semibold">{labels.text}</p>
        {usable ? null : <p className="font-semibold">{labels.notUsable}</p>}
      </div>
    </div>
  );
}
