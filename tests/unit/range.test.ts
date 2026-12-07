import { describe, expect, it } from "vitest";
import { evaluateRange, parseDecimal, rangeMessage } from "@/lib/tech/range";

describe("evaluateRange", () => {
  it("bajo el mínimo → low; sobre el máximo con coma decimal → high", () => {
    expect(evaluateRange("500", 1000, null)).toBe("low");
    expect(evaluateRange("95,5", null, 90)).toBe("high");
  });

  it("texto no numérico → invalid", () => {
    expect(evaluateRange("abc", 0, 1)).toBe("invalid");
    expect(evaluateRange("1,2,3", 0, 10)).toBe("invalid");
  });

  it("vacío o solo espacios → empty", () => {
    expect(evaluateRange("", 0, 1)).toBe("empty");
    expect(evaluateRange("   ", 0, 1)).toBe("empty");
  });

  it("dentro del rango o sin límites → ok, incluidos los bordes", () => {
    expect(evaluateRange("1500", 1000, null)).toBe("ok");
    expect(evaluateRange("1000", 1000, 2000)).toBe("ok");
    expect(evaluateRange("2000.0", 1000, 2000)).toBe("ok");
    expect(evaluateRange("-5", null, null)).toBe("ok");
  });
});

describe("parseDecimal", () => {
  it("acepta coma o punto decimal", () => {
    expect(parseDecimal("95,5")).toBe(95.5);
    expect(parseDecimal("95.5")).toBe(95.5);
    expect(parseDecimal("abc")).toBeUndefined();
  });
});

describe("rangeMessage", () => {
  it("mínimo y máximo en español", () => {
    expect(rangeMessage("low", 1000, null, "MΩ", "es")).toBe("Fuera de rango: mínimo 1000 MΩ.");
    expect(rangeMessage("high", null, 90, "°C", "es")).toBe("Fuera de rango: máximo 90 °C.");
    expect(rangeMessage("high", null, 0.5, null, "es")).toBe("Fuera de rango: máximo 0,5.");
  });

  it("mínimo y máximo en inglés", () => {
    expect(rangeMessage("low", 1000, null, "MΩ", "en")).toBe("Out of range: minimum 1000 MΩ.");
    expect(rangeMessage("high", null, 90, "°C", "en")).toBe("Out of range: maximum 90 °C.");
  });

  it("ok y empty no muestran mensaje; invalid pide un número", () => {
    expect(rangeMessage("ok", 0, 1, null, "es")).toBe("");
    expect(rangeMessage("empty", 0, 1, null, "en")).toBe("");
    expect(rangeMessage("invalid", 0, 1, null, "es")).toBe("Ingrese un número válido.");
  });
});
