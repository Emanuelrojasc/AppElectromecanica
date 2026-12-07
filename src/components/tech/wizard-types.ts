// Datos que la página /tech/orders/[id] carga en el servidor y entrega al wizard (serializables).
export type WizardSafetyStep = {
  id: string;
  position: number;
  instruction: string;
  isCritical: boolean;
  response: string | null;
};

export type WizardChecklistStep = {
  id: string;
  position: number;
  name: string;
  unit: string | null;
  instruction: string;
  isRequired: boolean;
  value: string | null;
  isOutOfRange: boolean;
};

export type WizardEquipment = {
  id: string;
  label: string;
  steps: WizardChecklistStep[];
};

export type WizardOrder = {
  id: string;
  number: string;
  status: string;
  statusLabel: string;
  place: string;
};

export type WizardData = {
  order: WizardOrder;
  safety: WizardSafetyStep[];
  equipment: WizardEquipment[];
  activities: string[];
};
