import { StyleSheet } from "@react-pdf/renderer";
import { defineCopy } from "@/i18n/locale";
import { tokens } from "@/lib/design/tokens";
import { pdfFontFamily } from "./fonts";

// Textos (es/en), estilos y formato de fechas del informe PDF de mantenimiento. Colores de los tokens de diseño.

const t = tokens.light;

export const copy = defineCopy({
  es: {
    title: "Informe de mantenimiento",
    kind: { preventive: "Preventivo", corrective: "Correctivo" },
    draft: "BORRADOR",
    client: "Cliente",
    site: "Sede",
    scheduled: "Programada",
    started: "Inicio",
    finished: "Fin",
    reason: "Motivo",
    equipment: "Equipos y mediciones",
    measurement: "Medición",
    value: "Valor",
    outOfRange: "Fuera de rango",
    noValue: "Sin registro",
    safety: "Seguridad",
    critical: "Crítico",
    activities: "Actividades realizadas",
    parts: "Repuestos utilizados",
    notes: "Observaciones generales",
    photos: "Fotos",
    reception: "Recepción",
    decision: {
      accepted: "Aceptado",
      accepted_with_notes: "Aceptado con observaciones",
      rejected: "Rechazado",
    },
    signedBy: "Recibe",
    signatureNote: "La firma se guarda como imagen; no es una firma digital certificada.",
    none: "Sin registros.",
    taxId: "Cédula jurídica",
  },
  en: {
    title: "Maintenance report",
    kind: { preventive: "Preventive", corrective: "Corrective" },
    draft: "DRAFT",
    client: "Client",
    site: "Site",
    scheduled: "Scheduled",
    started: "Started",
    finished: "Finished",
    reason: "Reason",
    equipment: "Equipment and measurements",
    measurement: "Measurement",
    value: "Value",
    outOfRange: "Out of range",
    noValue: "Not recorded",
    safety: "Safety",
    critical: "Critical",
    activities: "Activities performed",
    parts: "Parts used",
    notes: "General notes",
    photos: "Photos",
    reception: "Acceptance",
    decision: {
      accepted: "Accepted",
      accepted_with_notes: "Accepted with notes",
      rejected: "Rejected",
    },
    signedBy: "Received by",
    signatureNote: "The signature is stored as an image; it is not a certified digital signature.",
    none: "No records.",
    taxId: "Tax ID",
  },
});

export const s = StyleSheet.create({
  page: {
    padding: 40,
    paddingBottom: 56,
    fontFamily: pdfFontFamily,
    fontSize: 10,
    color: t.fg,
    lineHeight: 1.4,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: t.border,
  },
  logo: { width: 48, height: 48, objectFit: "contain", marginBottom: 4 },
  orgName: { fontSize: 12, fontWeight: 700 },
  muted: { color: t.fgMuted },
  title: { fontSize: 16, fontWeight: 700, textAlign: "right" },
  number: { fontSize: 12, textAlign: "right" },
  meta: { flexDirection: "row", flexWrap: "wrap", marginBottom: 8 },
  metaItem: { width: "50%", marginBottom: 6 },
  label: { fontSize: 8, color: t.fgMuted, textTransform: "uppercase", letterSpacing: 1.5 },
  section: { marginTop: 12 },
  sectionTitle: {
    fontSize: 11,
    fontWeight: 700,
    marginBottom: 6,
    paddingBottom: 2,
    borderBottomWidth: 1,
    borderBottomColor: t.border,
  },
  subTitle: { fontWeight: 700, marginTop: 4, marginBottom: 4 },
  row: {
    flexDirection: "row",
    paddingVertical: 3,
    borderBottomWidth: 1,
    borderBottomColor: t.border,
  },
  cellName: { width: "60%" },
  cellValue: { width: "40%", textAlign: "right" },
  outOfRange: { color: t.destructive, fontWeight: 700 },
  bullet: { marginBottom: 2 },
  photos: { flexDirection: "row", flexWrap: "wrap" },
  photo: { width: "33%", padding: 4 },
  photoImage: { width: "100%", height: 120, objectFit: "cover" },
  signature: { width: 160, height: 64, objectFit: "contain", marginTop: 4 },
  watermark: {
    position: "absolute",
    top: 360,
    left: 0,
    right: 0,
    textAlign: "center",
    fontSize: 96,
    fontWeight: 700,
    color: t.border,
    transform: "rotate(-30deg)",
  },
  footer: {
    position: "absolute",
    bottom: 24,
    left: 40,
    right: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8,
    color: t.fgMuted,
  },
});

export type Copy = (typeof copy)["es"];

export function formatDate(value: string | null, locale: "es" | "en"): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat(locale === "es" ? "es-CR" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Costa_Rica",
  }).format(new Date(value));
}
