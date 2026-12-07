import type { OrderStatus } from "@/lib/orders/state-machine";
import type { Result } from "@/lib/result";
import type { PhotoActions } from "@/lib/tech/photo-upload";
import type { AddOrderPartInput, CatalogPart, RemoveOrderPartInput } from "@/lib/validation/parts";
import type { CloseReadiness, OrderPhoto } from "@/lib/validation/tech";

// Datos que la página /tech/orders/[id] carga en el servidor y entrega al wizard (serializables).
export type WizardSafetyStep = {
  id: string;
  position: number;
  instruction: string;
  isCritical: boolean;
  kind: string;
  responseType: "confirm" | "yes_no" | "text" | "photo";
  requiresEvidence: boolean;
  response: string | null;
  hasEvidence: boolean;
};

export type WizardChecklistStep = {
  id: string;
  position: number;
  name: string;
  unit: string | null;
  instruction: string;
  isRequired: boolean;
  /** Valor para mostrar (resúmenes). */
  value: string | null;
  isOutOfRange: boolean;
  dataType: "number" | "boolean" | "text" | "option" | "photo";
  min: number | null;
  max: number | null;
  options: string[];
  requiresPhoto: boolean;
  /** Valor crudo para el control editable: texto/número como cadena, sí/no como booleano. */
  raw: string | boolean | null;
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
  generalNotes: string;
};

export type WizardActivity = { id: string; description: string };

/** Repuesto usado en la orden, como lo ve el técnico: nombre y cantidad, sin costo ni precio. */
export type WizardPart = { id: string; name: string; quantity: number };

export type WizardData = {
  order: WizardOrder;
  safety: WizardSafetyStep[];
  equipment: WizardEquipment[];
  activities: WizardActivity[];
  parts: WizardPart[];
};

type StatusResult = Result<{ status: OrderStatus }>;

/** Server actions que la página entrega al wizard como props (los componentes no importan src/server). */
export type WizardActions = PhotoActions & {
  photoUrls: (input: { orderId: string }) => Promise<Result<OrderPhoto[]>>;
  addActivity: (input: { orderId: string; description: string }) => Promise<Result<{ id: string }>>;
  removeActivity: (input: { orderId: string; activityId: string }) => Promise<Result<void>>;
  saveGeneralNotes: (input: { orderId: string; notes: string }) => Promise<Result<void>>;
  closeReadiness: (input: { orderId: string }) => Promise<Result<CloseReadiness>>;
  completeOrder: (input: { orderId: string }) => Promise<StatusResult>;
  listParts: (input: { orderId: string }) => Promise<Result<CatalogPart[]>>;
  addOrderPart: (input: AddOrderPartInput) => Promise<Result<{ id: string }>>;
  removeOrderPart: (input: RemoveOrderPartInput) => Promise<Result<void>>;
  requestEvidenceUpload: (input: {
    orderId: string;
    safetyStepId: string;
  }) => Promise<Result<{ path: string; token: string }>>;
  recordSafetyResult: (input: {
    orderId: string;
    safetyStepId: string;
    response: string;
    evidencePath?: string;
  }) => Promise<Result<void>>;
  startWork: (input: { orderId: string }) => Promise<StatusResult>;
  stopWork: (input: {
    orderId: string;
    reason: string;
    unsafeCondition?: string;
  }) => Promise<StatusResult>;
  resumeWork: (input: { orderId: string }) => Promise<StatusResult>;
  recordResult: (input: {
    orderId: string;
    stepId: string;
    value: string | boolean;
    comment?: string;
  }) => Promise<Result<{ isOutOfRange: boolean }>>;
};
