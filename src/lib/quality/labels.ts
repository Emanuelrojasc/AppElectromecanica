import type { ComplaintCategory, ComplaintStatus } from "@/lib/validation/quality";

// Etiquetas de calificaciones y reclamos, compartidas por el portal y /complaints.
export const scoreLabel: Record<1 | 2 | 3 | 4 | 5, { es: string; en: string }> = {
  1: { es: "1 – Muy malo", en: "1 – Very poor" },
  2: { es: "2 – Malo", en: "2 – Poor" },
  3: { es: "3 – Regular", en: "3 – Fair" },
  4: { es: "4 – Bueno", en: "4 – Good" },
  5: { es: "5 – Excelente", en: "5 – Excellent" },
};

export const complaintCategoryLabel: Record<ComplaintCategory, { es: string; en: string }> = {
  quality: { es: "Calidad del trabajo", en: "Work quality" },
  timeliness: { es: "Puntualidad", en: "Timeliness" },
  conduct: { es: "Trato del personal", en: "Staff conduct" },
  billing: { es: "Facturación", en: "Billing" },
  safety: { es: "Seguridad", en: "Safety" },
  other: { es: "Otro", en: "Other" },
};

export const complaintStatusLabel: Record<ComplaintStatus, { es: string; en: string }> = {
  open: { es: "Abierto", en: "Open" },
  in_review: { es: "En revisión", en: "In review" },
  resolved: { es: "Resuelto", en: "Resolved" },
  closed: { es: "Cerrado", en: "Closed" },
};

/** Prefijo de la nota con que el trigger registra un cambio de asignación (paso 62). */
export const ASSIGNED_NOTE_PREFIX = "assigned_to:";
