import { describe, expect, it } from "vitest";
import { addYears, lifespanStatus } from "@/lib/lifespan/compute";

/** Fecha (YYYY-MM-DD) que está `days` días antes de `today`. */
function daysBefore(today: string, days: number): string {
  return new Date(Date.parse(`${today}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
}

const TODAY = "2026-12-07";
// Vida de 10 años = 3652,5 días. 2557 días → 70,007 % → 70,0; 2553 → 69,9; 3287 → 89,993 → 90,0; 3283 → 89,9.
const base = { lifeReferenceDate: null, expectedLifeYears: 10, today: TODAY };

describe("lifespanStatus", () => {
  it("exactamente 70 % consumido con los umbrales por defecto → yellow", () => {
    const status = lifespanStatus({ ...base, installedOn: daysBefore(TODAY, 2557) });
    expect(status.pctConsumed).toBe(70);
    expect(status.level).toBe("yellow");
    expect(status.levelLabel.es).toBe("Amarillo – planificar reemplazo");
  });

  it("por debajo de 70 % → green", () => {
    const status = lifespanStatus({ ...base, installedOn: daysBefore(TODAY, 2553) });
    expect(status.pctConsumed).toBe(69.9);
    expect(status.level).toBe("green");
    expect(status.levelLabel.es).toBe("Verde – en vida útil");
  });

  it("exactamente 90 % consumido → red", () => {
    const status = lifespanStatus({ ...base, installedOn: daysBefore(TODAY, 3287) });
    expect(status.pctConsumed).toBe(90);
    expect(status.level).toBe("red");
    expect(status.levelLabel.es).toBe("Rojo – reemplazo recomendado");
  });

  it("justo por debajo de 90 % → yellow", () => {
    const status = lifespanStatus({ ...base, installedOn: daysBefore(TODAY, 3283) });
    expect(status.pctConsumed).toBe(89.9);
    expect(status.level).toBe("yellow");
  });

  it("instalado hoy → green con 0 %", () => {
    const status = lifespanStatus({ ...base, installedOn: TODAY });
    expect(status).toMatchObject({
      level: "green",
      pctConsumed: 0,
      estimatedReplacement: "2036-12-07",
    });
  });

  it("respeta umbrales propios de la organización", () => {
    const installedOn = daysBefore(TODAY, 2557); // 70 %
    expect(lifespanStatus({ ...base, installedOn, warnPct: 75, criticalPct: 95 }).level).toBe(
      "green",
    );
    expect(lifespanStatus({ ...base, installedOn, warnPct: 50, criticalPct: 70 }).level).toBe(
      "red",
    );
  });

  it("sin fecha de referencia → unknown", () => {
    const status = lifespanStatus({ ...base, installedOn: null });
    expect(status).toEqual({ level: "unknown", levelLabel: { es: "Sin datos", en: "No data" } });
  });

  it.each([null, undefined, 0])("sin vida útil (%s) → unknown", (expectedLifeYears) => {
    const status = lifespanStatus({ ...base, installedOn: "2020-01-01", expectedLifeYears });
    expect(status.level).toBe("unknown");
    expect(status.pctConsumed).toBeUndefined();
  });

  it("usa lifeReferenceDate cuando existe, en lugar de installedOn", () => {
    const status = lifespanStatus({
      ...base,
      installedOn: daysBefore(TODAY, 3500), // 95,8 % desde la instalación
      lifeReferenceDate: TODAY, // reemplazado hoy
    });
    expect(status).toMatchObject({
      level: "green",
      pctConsumed: 0,
      estimatedReplacement: "2036-12-07",
    });
  });
});

describe("addYears", () => {
  it("suma años enteros y fracciones en meses", () => {
    expect(addYears("2020-03-15", 10)).toBe("2030-03-15");
    expect(addYears("2020-03-15", 2.5)).toBe("2022-09-15");
  });

  it("ajusta el 29 de febrero al último día del mes", () => {
    expect(addYears("2024-02-29", 1)).toBe("2025-02-28");
  });
});
