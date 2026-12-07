import { describe, expect, it } from "vitest";
import { paletteFor } from "@/components/charts/chart-palette";
import { tokens } from "@/lib/design/tokens";

const light = tokens.light.chartSeries;

describe("paletteFor", () => {
  it("paletteFor(3) son los tres primeros colores de tokens.light.chartSeries, en orden", () => {
    expect(paletteFor(3)).toEqual(light.slice(0, 3));
  });

  it("con más colores de los que tiene la paleta, repite desde el primero", () => {
    const colors = paletteFor(light.length + 2);
    expect(colors).toHaveLength(light.length + 2);
    expect(colors.slice(0, light.length)).toEqual([...light]);
    expect(colors.slice(light.length)).toEqual(light.slice(0, 2));
  });

  it("cada color devuelto existe en tokens.light.chartSeries", () => {
    for (const color of paletteFor(light.length * 2 + 1)) {
      expect(light).toContain(color);
    }
  });

  it("en modo oscuro usa tokens.dark.chartSeries", () => {
    expect(paletteFor(2, "dark")).toEqual(tokens.dark.chartSeries.slice(0, 2));
  });

  it("0 o un número negativo devuelven una lista vacía", () => {
    expect(paletteFor(0)).toEqual([]);
    expect(paletteFor(-4)).toEqual([]);
  });
});
