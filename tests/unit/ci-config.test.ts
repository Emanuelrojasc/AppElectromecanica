// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

describe(".github/workflows/ci.yml", () => {
  const ci = read(".github/workflows/ci.yml");

  it.each([
    "pnpm install --frozen-lockfile",
    "pnpm lint",
    "pnpm typecheck",
    "pnpm test",
    "pnpm build",
    "pnpm db:test",
    "pnpm test:e2e",
    "node-version-file: .nvmrc",
  ])("contiene %s", (needle) => {
    expect(ci).toContain(needle);
  });
});

describe("docs/DECISIONS.md", () => {
  it("tiene el encabezado de la tabla de decisiones", () => {
    expect(read("docs/DECISIONS.md")).toContain("| # | Decisión |");
  });
});
