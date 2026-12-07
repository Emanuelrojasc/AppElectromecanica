import { defineCopy } from "@/i18n/locale";

// Textos del marco del wizard del técnico; cada paso trae sus propios textos.
export const wizardCopy = defineCopy({
  es: {
    steps: {
      safety: "Seguridad",
      checklist: "Checklist",
      photos: "Fotos",
      activities: "Actividades",
      parts: "Repuestos",
      closing: "Cierre",
    },
    progress: "Paso {current} de {total}",
    previous: "Anterior",
    next: "Siguiente",
    offline:
      "Sin conexión. Sus respuestas se guardan en este dispositivo y se enviarán al recuperar la señal.",
    recovered: "Se recuperaron respuestas guardadas en este dispositivo.",
  },
  en: {
    steps: {
      safety: "Safety",
      checklist: "Checklist",
      photos: "Photos",
      activities: "Activities",
      parts: "Parts",
      closing: "Closing",
    },
    progress: "Step {current} of {total}",
    previous: "Previous",
    next: "Next",
    offline:
      "You are offline. Your answers are saved on this device and will be sent when the signal returns.",
    recovered: "Answers saved on this device were recovered.",
  },
});

export type WizardCopy = (typeof wizardCopy)["es"];
