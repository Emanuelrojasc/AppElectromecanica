import Papa from "papaparse";
import { readSheet } from "read-excel-file/node";

/** Máximo de filas de datos por archivo (sin contar el encabezado). */
export const MAX_IMPORT_ROWS = 2000;

export type ImportRow = Record<string, string>;

export type ParseError = "UNSUPPORTED_FILE" | "TOO_MANY_ROWS" | "INVALID_FILE";

export type ParsedFile =
  | { ok: true; headers: string[]; rows: ImportRow[] }
  | { ok: false; error: ParseError };

type CellValue = string | number | boolean | Date | null | undefined;

/** Fecha de Excel → AAAA-MM-DD (read-excel-file entrega las fechas como Date en UTC). */
function cellToString(value: CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).trim();
}

function toRows(headers: string[], matrix: CellValue[][]): ImportRow[] {
  return matrix
    .map((cells) => {
      const row: ImportRow = {};
      headers.forEach((header, index) => {
        row[header] = cellToString(cells[index]);
      });
      return row;
    })
    .filter((row) => Object.values(row).some((value) => value !== ""));
}

function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot === -1 ? "" : fileName.slice(dot + 1).toLowerCase();
}

function parseCsv(data: Buffer): ParsedFile {
  const text = data.toString("utf8").replace(/^﻿/, "");
  const result = Papa.parse<Record<string, string | undefined>>(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim(),
  });
  const headers = (result.meta.fields ?? []).filter((header) => header !== "");
  const rows = result.data.map((record) => {
    const row: ImportRow = {};
    for (const header of headers) row[header] = (record[header] ?? "").trim();
    return row;
  });
  return { ok: true, headers, rows };
}

async function parseXlsx(data: Buffer): Promise<ParsedFile> {
  try {
    const [headerRow = [], ...body] = (await readSheet(data)) as CellValue[][];
    const headers = headerRow.map(cellToString).filter((header) => header !== "");
    return { ok: true, headers, rows: toRows(headers, body) };
  } catch {
    return { ok: false, error: "INVALID_FILE" };
  }
}

/**
 * Lee un archivo de importación: `.csv` (UTF-8, coma, con encabezado) o `.xlsx` (primera hoja).
 * Toda celda llega como texto recortado; las filas vacías se omiten.
 */
export async function parseImportFile(
  fileName: string,
  data: Buffer | ArrayBuffer | Uint8Array,
): Promise<ParsedFile> {
  const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
  const extension = extensionOf(fileName);
  let parsed: ParsedFile;
  if (extension === "csv") parsed = parseCsv(buffer);
  else if (extension === "xlsx") parsed = await parseXlsx(buffer);
  else return { ok: false, error: "UNSUPPORTED_FILE" };

  if (parsed.ok && parsed.rows.length > MAX_IMPORT_ROWS) {
    return { ok: false, error: "TOO_MANY_ROWS" };
  }
  return parsed;
}
