import writeXlsxFile from "write-excel-file/node";

export const IMPORT_ENTITIES = ["clients", "sites", "contacts", "equipment"] as const;
export type ImportEntity = (typeof IMPORT_ENTITIES)[number];

/** Columnas de cada plantilla: exactamente las claves que lee `public.import_rows`. */
export const importColumns = {
  clients: [
    "trade_name",
    "legal_name",
    "id_type",
    "id_number",
    "economic_activity_code",
    "phone",
    "billing_email",
    "preferred_locale",
  ],
  sites: [
    "client_id_number",
    "name",
    "province",
    "canton",
    "district",
    "address",
    "latitude",
    "longitude",
  ],
  contacts: [
    "client_id_number",
    "name",
    "position",
    "email",
    "phone",
    "is_primary",
    "receives_reports",
    "locale",
  ],
  equipment: [
    "client_id_number",
    "site_name",
    "equipment_type_code",
    "internal_code",
    "location_detail",
    "brand",
    "model",
    "serial_number",
    "installed_on",
    "last_maintenance_on",
    "preventive_frequency_days",
  ],
} as const satisfies Record<ImportEntity, readonly string[]>;

export function isImportEntity(value: string): value is ImportEntity {
  return (IMPORT_ENTITIES as readonly string[]).includes(value);
}

/** Plantilla CSV: solo la fila de encabezados, separada por comas, sin BOM. */
export function templateCsv(entity: ImportEntity): string {
  return `${importColumns[entity].join(",")}\n`;
}

/** Plantilla .xlsx: una hoja con la fila de encabezados. */
export async function templateXlsx(entity: ImportEntity): Promise<Buffer> {
  return writeXlsxFile([[...importColumns[entity]]], { sheet: entity }).toBuffer();
}
