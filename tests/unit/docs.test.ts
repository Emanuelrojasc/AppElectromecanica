// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

function headings(markdown: string, level: string): string[] {
  const prefix = `${level} `;
  return markdown
    .split("\n")
    .filter((line) => line.startsWith(prefix))
    .map((line) => line.slice(prefix.length).trim());
}

function migrationObjects(): string[] {
  const dir = resolve(root, "supabase/migrations");
  const names = new Set<string>();
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql"))) {
    const sql = readFileSync(resolve(dir, file), "utf8");
    for (const match of sql.matchAll(/create (?:table|view) public\.(\w+)/g)) {
      names.add(match[1]);
    }
  }
  return [...names].sort();
}

describe("docs/DATA_DICTIONARY.md", () => {
  it("documenta cada tabla y vista creada en supabase/migrations", () => {
    const objects = migrationObjects();
    expect(objects.length).toBeGreaterThan(0);
    const documented = new Set(headings(read("docs/DATA_DICTIONARY.md"), "###"));
    const missing = objects.filter((name) => !documented.has(name));
    expect(missing).toEqual([]);
  });
});

describe("docs/ACCEPTANCE.md", () => {
  it("tiene un encabezado por cada una de las nueve épicas", () => {
    const found = headings(read("docs/ACCEPTANCE.md"), "##");
    for (let epic = 1; epic <= 9; epic++) {
      expect(found.some((h) => h === `Épica ${epic}` || h.startsWith(`Épica ${epic} `))).toBe(true);
    }
  });
});

describe("docs/PRD.md", () => {
  it("tiene las secciones obligatorias", () => {
    const found = headings(read("docs/PRD.md"), "##");
    for (const section of ["Visión", "Usuarios", "Alcance v1", "Fuera de alcance", "Métricas"]) {
      expect(found).toContain(section);
    }
  });
});
