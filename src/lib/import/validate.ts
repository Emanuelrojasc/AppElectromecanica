import type { ZodType } from "zod";
import type { ImportRow } from "@/lib/import/parse";
import { type ImportEntity, importColumns } from "@/lib/import/templates";
import { clientSchema, digitsOnly } from "@/lib/validation/clients";
import { equipmentSchema } from "@/lib/validation/equipment";
import { contactSchema, siteSchema } from "@/lib/validation/sites";

/** Un error del archivo. `row` usa la numeración del archivo (encabezado = 1); `row: 0` = encabezados. */
export type ImportError = { row: number; column: string; message: string };

export const IMPORT_MESSAGES = {
  required: "Este dato es obligatorio.",
  boolean: "Use true o false.",
  duplicate: (firstRow: number) => `Repetido: ya aparece en la fila ${firstRow}.`,
  headers: (missing: string[], extra: string[]) =>
    [
      "Los encabezados no coinciden con la plantilla.",
      missing.length > 0 ? `Faltan: ${missing.join(", ")}.` : "",
      extra.length > 0 ? `Sobran: ${extra.join(", ")}.` : "",
    ]
      .filter(Boolean)
      .join(" "),
} as const;

// Los valores que acepta el cast ::boolean de Postgres en import_rows (vacío = false).
const TRUE_VALUES = new Set(["true", "t", "1", "yes"]);
const FALSE_VALUES = new Set(["", "false", "f", "0", "no"]);

type EntityRule = {
  schema: ZodType;
  /** Fila del archivo → entrada del esquema zod (claves camelCase). */
  toInput: (row: ImportRow) => Record<string, unknown>;
  /** Columna obligatoria que el esquema no cubre (referencias por identificación o nombre). */
  required: string[];
  booleans: string[];
  /** Columna que no puede repetirse dentro del archivo. */
  unique?: string;
};

const equipmentRowSchema = equipmentSchema.pick({
  internalCode: true,
  locationDetail: true,
  brand: true,
  model: true,
  serialNumber: true,
  installedOn: true,
  lastMaintenanceOn: true,
  preventiveFrequencyDays: true,
});

const RULES: Record<ImportEntity, EntityRule> = {
  clients: {
    schema: clientSchema,
    toInput: (r) => ({
      tradeName: r.trade_name,
      legalName: r.legal_name,
      idType: r.id_type,
      idNumber: digitsOnly(r.id_number ?? ""),
      billingEmail: r.billing_email,
      phone: digitsOnly(r.phone ?? ""),
      preferredLocale: r.preferred_locale || "es",
    }),
    required: [],
    booleans: [],
    unique: "id_number",
  },
  sites: {
    schema: siteSchema,
    toInput: (r) => ({
      name: r.name,
      province: r.province,
      canton: r.canton,
      district: r.district,
      address: r.address,
      latitude: r.latitude,
      longitude: r.longitude,
    }),
    required: ["client_id_number"],
    booleans: [],
  },
  contacts: {
    schema: contactSchema,
    toInput: (r) => ({
      name: r.name,
      position: r.position,
      email: r.email,
      phone: r.phone,
      isPrimary: TRUE_VALUES.has((r.is_primary ?? "").toLowerCase()),
      receivesReports: TRUE_VALUES.has((r.receives_reports ?? "").toLowerCase()),
      locale: r.locale || "es",
    }),
    required: ["client_id_number"],
    booleans: ["is_primary", "receives_reports"],
  },
  equipment: {
    schema: equipmentRowSchema,
    toInput: (r) => ({
      internalCode: r.internal_code,
      locationDetail: r.location_detail,
      brand: r.brand,
      model: r.model,
      serialNumber: r.serial_number,
      installedOn: r.installed_on,
      lastMaintenanceOn: r.last_maintenance_on,
      preventiveFrequencyDays: r.preventive_frequency_days,
    }),
    required: ["client_id_number", "site_name", "equipment_type_code"],
    booleans: [],
    unique: "internal_code",
  },
};

/** camelCase del esquema → columna snake_case de la plantilla. */
function toColumn(key: string): string {
  return key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

function headerError(entity: ImportEntity, headers: string[]): ImportError | null {
  const expected: readonly string[] = importColumns[entity];
  const missing = expected.filter((column) => !headers.includes(column));
  const extra = headers.filter((header) => !expected.includes(header));
  if (missing.length === 0 && extra.length === 0) return null;
  return { row: 0, column: "", message: IMPORT_MESSAGES.headers(missing, extra) };
}

function rowErrors(rule: EntityRule, row: ImportRow, rowNumber: number): ImportError[] {
  const errors: ImportError[] = [];
  const seen = new Set<string>();
  const add = (column: string, message: string) => {
    if (seen.has(column)) return;
    seen.add(column);
    errors.push({ row: rowNumber, column, message });
  };
  for (const column of rule.required) {
    if (!row[column]) add(column, IMPORT_MESSAGES.required);
  }
  for (const column of rule.booleans) {
    if (
      !TRUE_VALUES.has((row[column] ?? "").toLowerCase()) &&
      !FALSE_VALUES.has((row[column] ?? "").toLowerCase())
    ) {
      add(column, IMPORT_MESSAGES.boolean);
    }
  }
  const parsed = rule.schema.safeParse(rule.toInput(row));
  if (!parsed.success) {
    for (const issue of parsed.error.issues) add(toColumn(String(issue.path[0])), issue.message);
  }
  return errors;
}

/**
 * Valida todas las filas de un archivo ya leído. Si los encabezados no coinciden con la plantilla
 * devuelve un solo error con `row: 0` y no revisa filas. La primera fila de datos es la 2.
 */
export function validateRows(
  entity: ImportEntity,
  headers: string[],
  rows: ImportRow[],
): ImportError[] {
  const header = headerError(entity, headers);
  if (header) return [header];

  const rule = RULES[entity];
  const errors: ImportError[] = [];
  const firstSeen = new Map<string, number>();
  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    const rowErrorList = rowErrors(rule, row, rowNumber);
    if (rule.unique) {
      const key =
        rule.unique === "id_number"
          ? digitsOnly(row.id_number ?? "")
          : (row[rule.unique] ?? "").trim();
      const first = key ? firstSeen.get(key) : undefined;
      if (first !== undefined && !rowErrorList.some((error) => error.column === rule.unique)) {
        rowErrorList.push({
          row: rowNumber,
          column: rule.unique,
          message: IMPORT_MESSAGES.duplicate(first),
        });
      } else if (key && first === undefined) {
        firstSeen.set(key, rowNumber);
      }
    }
    errors.push(...rowErrorList);
  });
  return errors;
}

/**
 * Normaliza las filas antes de enviarlas a `import_rows`: identificaciones y teléfonos sin guiones ni
 * espacios, igual que los compara validateRows (así "3-101-555001" y "3101555001" son el mismo cliente).
 */
export function normalizeRows(rows: ImportRow[]): ImportRow[] {
  return rows.map((row) => {
    const normalized: ImportRow = { ...row };
    for (const column of ["id_number", "client_id_number", "phone"]) {
      if (column in normalized) normalized[column] = digitsOnly(normalized[column] ?? "");
    }
    return normalized;
  });
}
