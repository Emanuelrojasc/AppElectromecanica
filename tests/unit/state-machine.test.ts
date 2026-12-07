// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { allowedTransitions, orderTransitions, statusLabel } from "@/lib/orders/state-machine";

const MIGRATIONS = "supabase/migrations";

/** Tuplas ('from', 'to', 'perm') del `insert into private.order_transitions values …;` de la migración. */
function migrationTransitions(): string[] {
  const file = readdirSync(MIGRATIONS).find((f) => f.endsWith("_state_machine.sql"));
  if (!file) throw new Error("No se encontró la migración *_state_machine.sql");
  const sql = readFileSync(join(MIGRATIONS, file), "utf8");
  const block = sql.match(/insert into private\.order_transitions values([\s\S]*?);/)?.[1];
  if (!block) throw new Error("No se encontró el insert into private.order_transitions");
  const withoutComments = block.replace(/--.*$/gm, "");
  return [
    ...withoutComments.matchAll(/\(\s*'([a-z_]+)'\s*,\s*'([a-z_]+)'\s*,\s*'([a-z_.]+)'\s*\)/g),
  ].map(([, from, to, perm]) => `${from}->${to}:${perm}`);
}

describe("máquina de estados de la orden", () => {
  it("orderTransitions tiene exactamente las filas de private.order_transitions", () => {
    const fromSql = migrationTransitions();
    const fromTs = orderTransitions.map((t) => `${t.from}->${t.to}:${t.permission}`);

    expect(fromSql.length).toBeGreaterThan(0);
    expect(new Set(fromTs)).toEqual(new Set(fromSql));
    expect(fromTs).toHaveLength(new Set(fromTs).size);
  });

  it("allowedTransitions filtra por estado de origen y permiso", () => {
    const technician = (permission: string) => permission === "orders.execute";
    expect(allowedTransitions("in_progress", technician).sort()).toEqual(["completed", "stopped"]);
    expect(allowedTransitions("scheduled", technician)).toEqual(["in_progress"]);
    expect(allowedTransitions("accepted", () => true)).toEqual([]);
    expect(allowedTransitions("scheduled", () => false)).toEqual([]);
  });

  it("statusLabel tiene etiqueta en español e inglés para cada estado", () => {
    const states = new Set(orderTransitions.flatMap((t) => [t.from, t.to]));
    for (const state of states) {
      expect(statusLabel[state].es.length).toBeGreaterThan(0);
      expect(statusLabel[state].en.length).toBeGreaterThan(0);
    }
    expect(statusLabel.pending_acceptance.es).toBe("Pendiente de recepción");
  });
});
