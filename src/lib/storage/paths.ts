// Única fuente de rutas de Storage. El primer segmento siempre es el organization_id: las políticas de
// storage.objects lo leen con (storage.foldername(name))[1]. Funciones puras, sin acceso a la red.

function segment(value: string): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.includes("/") ||
    value.includes("\\") ||
    value.includes("..")
  ) {
    throw new Error("invalid path segment");
  }
  return value;
}

/** Extensión sin punto, solo letras y dígitos (jpg, png, pdf, xlsx, csv). */
function extension(value: string): string {
  if (!/^[a-z0-9]{1,8}$/i.test(value)) throw new Error("invalid path segment");
  return value.toLowerCase();
}

function join(...parts: string[]): string {
  return parts.map(segment).join("/");
}

/** org-assets: logo y archivos de la organización. */
export function orgAssetPath(org: string, file: string): string {
  return join(org, file);
}

/** order-photos: {org}/{order}/{id}.{ext} */
export function orderPhotoPath(org: string, order: string, id: string, ext: string): string {
  return join(org, order, `${segment(id)}.${extension(ext)}`);
}

/** signatures: {org}/{order}/{id}.png */
export function signaturePath(org: string, order: string, id: string): string {
  return join(org, order, `${segment(id)}.png`);
}

/** expense-receipts: {org}/{order}/{id}.{ext} */
export function receiptPath(org: string, order: string, id: string, ext: string): string {
  return join(org, order, `${segment(id)}.${extension(ext)}`);
}

/** reports: {org}/{client}/{order}/v{version}-{locale}.pdf — el client_id permite la lectura P3. */
export function reportPath(
  org: string,
  client: string,
  order: string,
  version: number,
  locale: "es" | "en",
): string {
  if (!Number.isInteger(version) || version < 1) throw new Error("invalid path segment");
  if (locale !== "es" && locale !== "en") throw new Error("invalid path segment");
  return join(org, client, order, `v${version}-${locale}.pdf`);
}

/** quotes: {org}/{client}/{quote}.pdf */
export function quotePdfPath(org: string, client: string, quote: string): string {
  return join(org, client, `${segment(quote)}.pdf`);
}

/** imports: {org}/{user}/{id}.{ext} */
export function importPath(org: string, user: string, id: string, ext: string): string {
  return join(org, user, `${segment(id)}.${extension(ext)}`);
}

/** order-photos: evidencia de un paso de seguridad, {org}/{order}/safety/{stepId}-{id}.jpg */
export function safetyEvidencePath(org: string, order: string, stepId: string, id: string): string {
  return join(org, order, "safety", `${segment(stepId)}-${segment(id)}.jpg`);
}
