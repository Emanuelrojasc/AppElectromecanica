// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, type ThemeTokens, tokens } from "@/lib/design/tokens";

type ColorKey = Exclude<keyof ThemeTokens, "chartSeries">;
type Pair = [ColorKey, ColorKey];

// Texto normal: AA exige 4.5:1.
const textPairs: Pair[] = [
  ["fg", "background"],
  ["fg", "surface"],
  ["fgMuted", "background"],
  ["fgMuted", "surface"],
  ["primaryFg", "primary"],
  ["link", "background"],
  ["link", "surface"],
  ["destructive", "surface"],
  ["warningFg", "surface"],
  ["successFg", "surface"],
];

// Componentes (bordes de foco, iconos, semáforos): 3:1.
const componentPairs: Pair[] = [
  ["accent", "background"],
  ["accent", "surface"],
  ["warning", "surface"],
  ["destructive", "background"],
  ["success", "surface"],
];

describe.each(["light", "dark"] as const)("contraste en modo %s", (mode) => {
  const t = tokens[mode];

  it.each(textPairs)("texto %s sobre %s ≥ 4.5", (fg, bg) => {
    expect(contrastRatio(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(componentPairs)("componente %s sobre %s ≥ 3", (fg, bg) => {
    expect(contrastRatio(t[fg], t[bg])).toBeGreaterThanOrEqual(3);
  });

  it("el texto del CTA alcanza 4.5 sobre --cta", () => {
    const ctaText = mode === "light" ? "#FFFFFF" : t.primaryFg;
    expect(contrastRatio(ctaText, t.cta)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("decisiones de color", () => {
  it("blanco sobre Teal 600 no llega a 4.5 (por eso el CTA es #157A60)", () => {
    expect(contrastRatio("#FFFFFF", "#1F9E7E")).toBeLessThan(4.5);
    expect(tokens.light.cta).toBe("#157A60");
  });

  it("cada hex de tokens.light aparece en globals.css", () => {
    const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8").toUpperCase();
    const missing = Object.values(tokens.light)
      .flat()
      .filter((hex) => !css.includes(hex.toUpperCase()));
    expect(missing).toEqual([]);
  });
});
