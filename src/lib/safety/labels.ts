import { defineCopy } from "@/i18n/locale";
import type { RiskKind, SafetyResponseType, SafetyStepKind } from "@/lib/validation/safety";

type SafetyEnumLabels = {
  stepKinds: Record<SafetyStepKind, string>;
  responseTypes: Record<SafetyResponseType, string>;
  riskKinds: Record<RiskKind, string>;
};

/** Nombres visibles de los enums de procedimientos de seguridad. */
export const safetyEnumLabels = defineCopy<SafetyEnumLabels>({
  es: {
    stepKinds: {
      risk_assessment: "Evaluación de riesgos",
      loto: "Bloqueo y etiquetado (LOTO)",
      verification: "Verificación",
      permit: "Permiso de trabajo",
      ppe: "Equipo de protección",
      other: "Otro",
    },
    responseTypes: { confirm: "Confirmar", yes_no: "Sí o no", text: "Texto", photo: "Foto" },
    riskKinds: {
      height: "Trabajo en altura",
      electrical_energy: "Energía eléctrica",
      unexpected_start: "Arranque inesperado",
      residual_energy: "Energía residual",
      fluids: "Fluidos",
      confined_space: "Espacio confinado",
      other: "Otro",
    },
  },
  en: {
    stepKinds: {
      risk_assessment: "Risk assessment",
      loto: "Lockout/tagout (LOTO)",
      verification: "Verification",
      permit: "Work permit",
      ppe: "Protective equipment",
      other: "Other",
    },
    responseTypes: { confirm: "Confirm", yes_no: "Yes or no", text: "Text", photo: "Photo" },
    riskKinds: {
      height: "Work at height",
      electrical_energy: "Electrical energy",
      unexpected_start: "Unexpected start",
      residual_energy: "Residual energy",
      fluids: "Fluids",
      confined_space: "Confined space",
      other: "Other",
    },
  },
});
