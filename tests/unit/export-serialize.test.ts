// @vitest-environment node
import { describe, expect, it } from "vitest";
import { toCsv, toXlsx } from "@/lib/export/serialize";

const BOM = "﻿";

/** Líneas del CSV sin el BOM ni el último \r\n. */
function lines(csv: string): string[] {
  return csv.slice(BOM.length).replace(/\r\n$/, "").split("\r\n");
}

describe("toCsv", () => {
  it("empieza con el BOM UTF-8 y termina cada línea con \\r\\n", () => {
    const csv = toCsv(["a", "b"], [{ a: 1, b: 2 }]);
    expect(csv.startsWith(BOM)).toBe(true);
    expect(csv.slice(BOM.length)).toBe("a,b\r\n1,2\r\n");
  });

  it("pone entre comillas un valor con coma, comillas y salto de línea, y duplica las comillas internas", () => {
    const csv = toCsv(["nota"], [{ nota: 'dijo "hola", luego\nse fue' }]);
    expect(csv.slice(BOM.length)).toBe('nota\r\n"dijo ""hola"", luego\nse fue"\r\n');
  });

  it("neutraliza =SUM(A1) con un apóstrofo delante", () => {
    expect(lines(toCsv(["f"], [{ f: "=SUM(A1)" }]))[1]).toBe(`"'=SUM(A1)"`);
  });

  it.each(["+1", "-1+2", "@cmd"])("neutraliza también un texto que empieza con %s", (value) => {
    expect(lines(toCsv(["f"], [{ f: value }]))[1]).toBe(`"'${value}"`);
  });

  it("no altera un número negativo", () => {
    expect(lines(toCsv(["margen"], [{ margen: -500 }]))[1]).toBe("-500");
  });

  it("escribe null y undefined como vacío, fechas en ISO y respeta el orden de columnas", () => {
    const csv = toCsv(
      ["b", "a", "c", "d"],
      [{ a: null, b: new Date("2026-12-07T13:00:00Z"), c: undefined, d: true }],
    );
    expect(lines(csv)).toEqual(["b,a,c,d", "2026-12-07T13:00:00.000Z,,,true"]);
  });

  it("sin filas devuelve solo la línea de encabezados", () => {
    expect(lines(toCsv(["x", "y"], []))).toEqual(["x,y"]);
  });
});

describe("toXlsx", () => {
  it("devuelve un buffer que empieza con los bytes PK (zip de Office Open XML)", async () => {
    const buffer = await toXlsx(
      ["numero", "monto", "nota"],
      [{ numero: "OT-1", monto: 10, nota: null }],
    );
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.subarray(0, 2).toString("latin1")).toBe("PK");
  });
});
