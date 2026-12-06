"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Entity = "clients" | "sites" | "contacts" | "equipment";
type RowError = { row: number; column: string; message: string };
type Outcome =
  | { kind: "valid"; rows: number }
  | { kind: "errors"; errors: RowError[] }
  | { kind: "imported"; imported: number }
  | { kind: "failed"; message: string };

export type ImportFormLabels = {
  entity: string;
  file: string;
  validate: string;
  import: string;
  templateXlsx: string;
  templateCsv: string;
  entities: Record<Entity, string>;
  /** Plantillas con "{n}". */
  valid: string;
  imported: string;
  errorsTitle: string;
  headerRow: string;
  row: string;
  column: string;
  message: string;
  unexpected: string;
};

type ApiBody = {
  ok: boolean;
  data?: { rows?: number; errors?: RowError[]; imported?: number };
  error?: { message: string };
  report?: { errors: RowError[] };
};

const ENTITIES: Entity[] = ["clients", "sites", "contacts", "equipment"];

/** Sube el archivo a /api/v1/imports/<entidad> y muestra el reporte fila por fila. */
export function ImportForm({ labels }: { labels: ImportFormLabels }) {
  const [entity, setEntity] = useState<Entity>("clients");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(form: HTMLFormElement, mode: "validate" | "import") {
    const data = new FormData(form);
    data.set("mode", mode);
    setPending(true);
    setOutcome(null);
    try {
      const response = await fetch(`/api/v1/imports/${entity}`, { method: "POST", body: data });
      const body = (await response.json()) as ApiBody;
      const errors = body.data?.errors ?? body.report?.errors ?? [];
      if (errors.length > 0) setOutcome({ kind: "errors", errors });
      else if (body.ok && mode === "import")
        setOutcome({ kind: "imported", imported: body.data?.imported ?? 0 });
      else if (body.ok) setOutcome({ kind: "valid", rows: body.data?.rows ?? 0 });
      else setOutcome({ kind: "failed", message: body.error?.message ?? labels.unexpected });
    } catch {
      setOutcome({ kind: "failed", message: labels.unexpected });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form
        className="flex max-w-3xl flex-col gap-4 rounded-lg border border-border bg-surface p-6"
        onSubmit={(event) => {
          event.preventDefault();
          const submitter = (event.nativeEvent as SubmitEvent)
            .submitter as HTMLButtonElement | null;
          void submit(event.currentTarget, submitter?.value === "import" ? "import" : "validate");
        }}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="import-entity">{labels.entity}</Label>
            <select
              id="import-entity"
              value={entity}
              onChange={(event) => {
                setEntity(event.target.value as Entity);
                setOutcome(null);
              }}
              className="h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg"
            >
              {ENTITIES.map((value) => (
                <option key={value} value={value}>
                  {labels.entities[value]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="import-file">{labels.file}</Label>
            <Input
              id="import-file"
              name="file"
              type="file"
              accept=".xlsx,.csv"
              required
              className="h-11"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          <a href={`/api/v1/imports/${entity}?template=xlsx`} className="text-link hover:underline">
            {labels.templateXlsx}
          </a>
          <a href={`/api/v1/imports/${entity}?template=csv`} className="text-link hover:underline">
            {labels.templateCsv}
          </a>
        </div>
        <div className="flex flex-wrap gap-4">
          <Button
            type="submit"
            value="validate"
            variant="outline"
            disabled={pending}
            className="h-11"
          >
            {labels.validate}
          </Button>
          <Button
            type="submit"
            value="import"
            disabled={pending}
            className="h-11 bg-cta px-6 text-cta-foreground hover:bg-cta/90"
          >
            {labels.import}
          </Button>
        </div>
        {outcome?.kind === "valid" ? (
          <p role="status" className="text-sm text-success">
            {labels.valid.replace("{n}", String(outcome.rows))}
          </p>
        ) : null}
        {outcome?.kind === "imported" ? (
          <p role="status" className="text-sm text-success">
            {labels.imported.replace("{n}", String(outcome.imported))}
          </p>
        ) : null}
        {outcome?.kind === "failed" ? (
          <p role="alert" className="text-sm text-destructive">
            {outcome.message}
          </p>
        ) : null}
      </form>

      {outcome?.kind === "errors" ? (
        <section aria-labelledby="import-errors" className="flex flex-col gap-3">
          <h2 id="import-errors" className="text-lg font-bold text-fg">
            {labels.errorsTitle}
          </h2>
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-fg-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">{labels.row}</th>
                  <th className="px-4 py-3 font-semibold">{labels.column}</th>
                  <th className="px-4 py-3 font-semibold">{labels.message}</th>
                </tr>
              </thead>
              <tbody>
                {outcome.errors.map((error) => (
                  <tr
                    key={`${error.row}-${error.column}`}
                    className="border-b border-border last:border-0"
                  >
                    <td className="px-4 py-3 text-fg tabular-nums">
                      {error.row === 0 ? labels.headerRow : error.row}
                    </td>
                    <td className="px-4 py-3 text-fg">{error.column || "—"}</td>
                    <td className="px-4 py-3 text-destructive">{error.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
