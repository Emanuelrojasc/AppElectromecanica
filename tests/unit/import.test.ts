// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import writeXlsxFile from "write-excel-file/node";
import { MAX_IMPORT_ROWS, parseImportFile } from "@/lib/import/parse";
import { importColumns, templateCsv, templateXlsx } from "@/lib/import/templates";
import { normalizeRows, validateRows } from "@/lib/import/validate";

const FIXTURE = join(process.cwd(), "tests/fixtures/import/clients.csv");

function csv(lines: string[]): Buffer {
  return Buffer.from(`${lines.join("\n")}\n`, "utf8");
}

async function parseOk(fileName: string, data: Buffer) {
  const parsed = await parseImportFile(fileName, data);
  if (!parsed.ok) throw new Error(`no se pudo leer ${fileName}: ${parsed.error}`);
  return parsed;
}

describe("parseImportFile", () => {
  it("rechaza una extensión distinta de .csv y .xlsx", async () => {
    expect(await parseImportFile("datos.pdf", Buffer.from("%PDF-1.7"))).toEqual({
      ok: false,
      error: "UNSUPPORTED_FILE",
    });
  });

  it("lee el CSV de prueba con sus encabezados y una fila por línea de datos", async () => {
    const parsed = await parseOk("clients.csv", readFileSync(FIXTURE));
    expect(parsed.headers).toEqual([...importColumns.clients]);
    expect(parsed.rows).toHaveLength(readFileSync(FIXTURE, "utf8").trim().split("\n").length - 1);
    expect(parsed.rows[1]?.trade_name).toBe("Juan Pérez Mora");
  });

  it("quita el BOM y omite las líneas vacías", async () => {
    const data = Buffer.concat([
      Buffer.from([0xef, 0xbb, 0xbf]),
      csv([templateCsv("clients").trim(), "", "Uno,,fisica,112345678,,,,es", ""]),
    ]);
    const parsed = await parseOk("CLIENTES.CSV", data);
    expect(parsed.headers[0]).toBe("trade_name");
    expect(parsed.rows).toHaveLength(1);
  });

  it(`devuelve TOO_MANY_ROWS con más de ${MAX_IMPORT_ROWS} filas`, async () => {
    const body = Array.from(
      { length: MAX_IMPORT_ROWS + 1 },
      (_, i) => `Cliente ${i},,fisica,1${String(i).padStart(8, "0")},,,,es`,
    );
    const parsed = await parseImportFile(
      "muchos.csv",
      csv([templateCsv("clients").trim(), ...body]),
    );
    expect(parsed).toEqual({ ok: false, error: "TOO_MANY_ROWS" });
  });

  it("lee un .xlsx: números y fechas llegan como texto", async () => {
    const data = await writeXlsxFile(
      [
        [...importColumns.equipment],
        [
          "3101000001",
          "Edificio principal",
          "transformer",
          "TR-X",
          null,
          "ABB",
          null,
          null,
          new Date(Date.UTC(2024, 0, 15)),
          null,
          180,
        ],
      ],
      { dateFormat: "yyyy-mm-dd" },
    ).toBuffer();
    const parsed = await parseOk("equipos.xlsx", data);
    expect(parsed.headers).toEqual([...importColumns.equipment]);
    expect(parsed.rows[0]).toMatchObject({
      installed_on: "2024-01-15",
      preventive_frequency_days: "180",
      model: "",
    });
  });

  it("un .xlsx dañado devuelve INVALID_FILE", async () => {
    expect(await parseImportFile("roto.xlsx", Buffer.from("no es un zip"))).toEqual({
      ok: false,
      error: "INVALID_FILE",
    });
  });
});

describe("plantillas", () => {
  it("templateXlsx('clients') se lee con los encabezados de importColumns.clients", async () => {
    const parsed = await parseOk("plantilla-clients.xlsx", await templateXlsx("clients"));
    expect(parsed.headers).toEqual([...importColumns.clients]);
    expect(parsed.rows).toEqual([]);
  });

  it("templateCsv tiene solo la fila de encabezados de cada entidad", async () => {
    for (const entity of ["clients", "sites", "contacts", "equipment"] as const) {
      const parsed = await parseOk(`plantilla-${entity}.csv`, Buffer.from(templateCsv(entity)));
      expect(parsed.headers).toEqual([...importColumns[entity]]);
      expect(parsed.rows).toEqual([]);
    }
  });
});

describe("validateRows", () => {
  it("marca la fila 4 en id_number y la 5 por identificación repetida; las filas 2 y 3 quedan sin errores", async () => {
    const parsed = await parseOk("clients.csv", readFileSync(FIXTURE));
    const errors = validateRows("clients", parsed.headers, parsed.rows);

    expect(errors.filter((e) => e.row === 2 || e.row === 3)).toEqual([]);
    expect(errors).toContainEqual({
      row: 4,
      column: "id_number",
      message: "Cédula física: 9 dígitos.",
    });
    const duplicate = errors.find((e) => e.row === 5);
    expect(duplicate?.column).toBe("id_number");
    expect(duplicate?.message).toContain("fila 2");
  });

  it("encabezados distintos → un solo error con row 0 y ningún error de fila", () => {
    const headers: string[] = [
      ...importColumns.clients.filter((column) => column !== "id_number"),
      "cedula",
    ];
    const errors = validateRows("clients", headers, [{ trade_name: "", cedula: "x" }]);

    expect(errors).toHaveLength(1);
    expect(errors[0]?.row).toBe(0);
    expect(errors[0]?.message).toContain("id_number");
    expect(errors[0]?.message).toContain("cedula");
  });

  it("contactos: receives_reports sin correo y un booleano inválido fallan en su columna", () => {
    const headers = [...importColumns.contacts];
    const errors = validateRows("contacts", headers, [
      {
        client_id_number: "3101000001",
        name: "Ana",
        position: "",
        email: "",
        phone: "",
        is_primary: "true",
        receives_reports: "1",
        locale: "es",
      },
      {
        client_id_number: "3101000001",
        name: "Luis",
        position: "",
        email: "",
        phone: "",
        is_primary: "quizá",
        receives_reports: "",
        locale: "es",
      },
    ]);
    expect(errors).toContainEqual({
      row: 2,
      column: "email",
      message: "Indique un correo para enviar informes.",
    });
    expect(errors).toContainEqual({ row: 3, column: "is_primary", message: "Use true o false." });
  });

  it("equipos: referencias obligatorias, fecha futura y código interno repetido", () => {
    const headers = [...importColumns.equipment];
    const base = {
      client_id_number: "3101000001",
      site_name: "Edificio principal",
      equipment_type_code: "transformer",
      internal_code: "TR-9",
      location_detail: "",
      brand: "",
      model: "",
      serial_number: "",
      installed_on: "",
      last_maintenance_on: "",
      preventive_frequency_days: "180",
    };
    const errors = validateRows("equipment", headers, [
      base,
      { ...base, site_name: "", installed_on: "2999-01-01" },
      { ...base, preventive_frequency_days: "0" },
    ]);
    expect(errors.filter((e) => e.row === 2)).toEqual([]);
    expect(
      errors
        .filter((e) => e.row === 3)
        .map((e) => e.column)
        .sort(),
    ).toEqual(["installed_on", "internal_code", "site_name"]);
    expect(
      errors
        .filter((e) => e.row === 4)
        .map((e) => e.column)
        .sort(),
    ).toEqual(["internal_code", "preventive_frequency_days"]);
  });

  it("normalizeRows quita guiones de las identificaciones antes de importar", () => {
    expect(
      normalizeRows([{ id_number: "3-101-555001", phone: "2222-3333", trade_name: "A-B" }]),
    ).toEqual([{ id_number: "3101555001", phone: "22223333", trade_name: "A-B" }]);
  });
});
