// Serialización de exportaciones (paso 66): CSV para Excel y Power BI, y XLSX con write-excel-file.
import writeXlsxFile from "write-excel-file/node";

export type ExportRow = Record<string, unknown>;

const BOM = "﻿";
/** Un texto que empieza así se interpreta como fórmula en Excel (inyección CSV). */
const FORMULA_START = /^[=+\-@]/;
const NEEDS_QUOTES = /[",\r\n]/;

/** Valor de una celda como texto: null → vacío, fechas en ISO, el resto con String(). */
function asText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/**
 * Campo CSV. Un texto que empieza con =, +, - o @ recibe un apóstrofo delante para que Excel no lo ejecute como
 * fórmula, y va entre comillas. También van entre comillas los valores con coma, comillas o saltos de línea, con
 * las comillas internas duplicadas. Los números no se tocan: -500 sigue siendo un número negativo.
 */
function csvField(value: unknown): string {
  const text = asText(value);
  const neutralized = typeof value === "string" && FORMULA_START.test(text);
  const safe = neutralized ? `'${text}` : text;
  return neutralized || NEEDS_QUOTES.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** CSV con BOM UTF-8, separador `,` y fin de línea `\r\n`; las columnas salen en el orden recibido. */
export function toCsv(columns: readonly string[], rows: readonly ExportRow[]): string {
  const lines = [
    columns.map(csvField).join(","),
    ...rows.map((row) => columns.map((column) => csvField(row[column])).join(",")),
  ];
  return `${BOM}${lines.join("\r\n")}\r\n`;
}

type XlsxValue = string | number | boolean | Date | null;

function asXlsx(value: unknown): XlsxValue {
  if (value === null || value === undefined) return null;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value instanceof Date
  ) {
    return value;
  }
  return asText(value);
}

/** Libro XLSX de una hoja: encabezados en la primera fila y una fila por registro, en el orden de `columns`. */
export async function toXlsx(
  columns: readonly string[],
  rows: readonly ExportRow[],
  sheet = "datos",
): Promise<Buffer> {
  const data = [[...columns], ...rows.map((row) => columns.map((column) => asXlsx(row[column])))];
  return writeXlsxFile(data, { sheet }).toBuffer();
}
