import { defineCopy } from "@/i18n/locale";

// Textos del wizard del técnico (paso 42). Los pasos se completan en 43–47.
export const wizardCopy = defineCopy({
  es: {
    steps: {
      safety: "Seguridad",
      checklist: "Checklist",
      photos: "Fotos",
      activities: "Actividades",
      closing: "Cierre",
    },
    progress: "Paso {current} de {total}",
    previous: "Anterior",
    next: "Siguiente",
    offline:
      "Sin conexión. Sus respuestas se guardan en este dispositivo y se enviarán al recuperar la señal.",
    recovered: "Se recuperaron respuestas guardadas en este dispositivo.",
    critical: "Crítico",
    required: "Obligatorio",
    pending: "Sin respuesta",
    outOfRange: "Fuera de rango",
    yes: "Sí",
    no: "No",
    noSafety: "Esta orden no tiene pasos de seguridad.",
    noChecklist: "Este equipo no tiene pasos de checklist.",
    noPhotos: "Todavía no hay fotos en esta orden.",
    noActivities: "Todavía no hay actividades registradas.",
    closingLead: "Revise el avance antes de cerrar la orden.",
    safetyDone: "Seguridad respondida",
    checklistDone: "Checklist respondido",
  },
  en: {
    steps: {
      safety: "Safety",
      checklist: "Checklist",
      photos: "Photos",
      activities: "Activities",
      closing: "Closing",
    },
    progress: "Step {current} of {total}",
    previous: "Previous",
    next: "Next",
    offline:
      "You are offline. Your answers are saved on this device and will be sent when the signal returns.",
    recovered: "Answers saved on this device were recovered.",
    critical: "Critical",
    required: "Required",
    pending: "No answer",
    outOfRange: "Out of range",
    yes: "Yes",
    no: "No",
    noSafety: "This order has no safety steps.",
    noChecklist: "This equipment has no checklist steps.",
    noPhotos: "There are no photos in this order yet.",
    noActivities: "No activities have been recorded yet.",
    closingLead: "Review the progress before closing the order.",
    safetyDone: "Safety answered",
    checklistDone: "Checklist answered",
  },
});

export type WizardCopy = (typeof wizardCopy)["es"];
