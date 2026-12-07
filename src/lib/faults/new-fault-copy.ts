import { defineCopy } from "@/i18n/locale";

// Textos del formulario de reporte de falla del portal (paso 41).
export const newFaultCopy = defineCopy({
  es: {
    eyebrow: "SOPORTE",
    title: "Reporte una falla.",
    lead: "Cuéntenos qué pasa. El equipo técnico recibe su reporte de inmediato.",
    site: "Sede",
    chooseSite: "Elija la sede",
    equipment: "Equipo (opcional)",
    noEquipment: "No sé o no aplica",
    description: "Descripción de la falla",
    descriptionHint: "Al menos 10 caracteres.",
    urgency: "Urgencia",
    urgencies: { low: "Baja", medium: "Media", high: "Alta", urgent: "Urgente" },
    photos: "Fotos (opcional)",
    photosHint: "Hasta 3 imágenes de 5 MB como máximo cada una.",
    submit: "Enviar reporte",
    sent: "Reporte enviado. Le avisaremos cuando se programe la atención.",
  },
  en: {
    eyebrow: "SUPPORT",
    title: "Report a fault.",
    lead: "Tell us what is happening. The technical team receives your report right away.",
    site: "Site",
    chooseSite: "Choose the site",
    equipment: "Equipment (optional)",
    noEquipment: "I don't know or not applicable",
    description: "Fault description",
    descriptionHint: "At least 10 characters.",
    urgency: "Urgency",
    urgencies: { low: "Low", medium: "Medium", high: "High", urgent: "Urgent" },
    photos: "Photos (optional)",
    photosHint: "Up to 3 images, 5 MB maximum each.",
    submit: "Send report",
    sent: "Report sent. We will let you know when the visit is scheduled.",
  },
});
