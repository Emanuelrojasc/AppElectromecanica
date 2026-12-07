import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type Status = "draft" | "approved" | "retired";

export type VersionToolbarLabels = {
  version: string;
  versions: string;
  statuses: Record<Status, string>;
  approvedBy: string;
  approve: string;
  createVersion: string;
  openDraft: string;
};

type VersionToolbarProps = {
  labels: VersionToolbarLabels;
  version: { id: string; templateId: string; version: number; status: Status };
  /** Nombre y fecha de quien aprobó, si la versión no es borrador. */
  approval?: { name: string; date: string };
  canApprove: boolean;
  /** Borrador existente del mismo procedimiento, si hay. */
  draftId?: string;
  siblings: { id: string; version: number }[];
  approveAction: (formData: FormData) => Promise<void>;
  createVersionAction: (formData: FormData) => Promise<void>;
};

const STATUS_VARIANT = { approved: "secondary", draft: "outline", retired: "outline" } as const;

/** Estado de la versión, quién la aprobó, acciones (aprobar / crear versión) y enlaces a versiones. */
export function VersionToolbar({
  labels,
  version,
  approval,
  canApprove,
  draftId,
  siblings,
  approveAction,
  createVersionAction,
}: VersionToolbarProps) {
  const isDraft = version.status === "draft";
  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
        <span className="text-sm text-fg-muted tabular-nums">
          {labels.version} {version.version}
        </span>
        <Badge variant={STATUS_VARIANT[version.status]}>{labels.statuses[version.status]}</Badge>
        {!isDraft && approval ? (
          <span className="text-sm text-fg">
            {labels.approvedBy} {approval.name} ·{" "}
            <span className="tabular-nums">{approval.date}</span>
          </span>
        ) : null}
        {isDraft && canApprove ? (
          <form action={approveAction}>
            <input type="hidden" name="versionId" value={version.id} />
            <Button type="submit" className="h-11 bg-cta px-6 text-cta-foreground hover:bg-cta/90">
              {labels.approve}
            </Button>
          </form>
        ) : null}
        {!isDraft && draftId ? (
          <Link href={`/catalog/safety/${draftId}`} className="text-sm text-link hover:underline">
            {labels.openDraft}
          </Link>
        ) : null}
        {!isDraft && !draftId ? (
          <form action={createVersionAction}>
            <input type="hidden" name="templateId" value={version.templateId} />
            <input type="hidden" name="versionId" value={version.id} />
            <Button type="submit" variant="outline" className="h-11 px-6">
              {labels.createVersion}
            </Button>
          </form>
        ) : null}
      </div>
      <nav aria-label={labels.versions} className="flex flex-wrap gap-3 text-sm">
        {siblings.map((v) =>
          v.id === version.id ? (
            <span key={v.id} aria-current="page" className="font-semibold text-fg tabular-nums">
              v{v.version}
            </span>
          ) : (
            <Link key={v.id} href={`/catalog/safety/${v.id}`} className="text-link tabular-nums">
              v{v.version}
            </Link>
          ),
        )}
      </nav>
    </>
  );
}
