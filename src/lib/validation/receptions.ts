import { z } from "zod";

// Entradas de las acciones de recepción (endpoint crítico 3 de §5).
export const RECEPTION_MESSAGES = {
  comment: "Escriba sus observaciones.",
  signature: "Firme para confirmar la recepción.",
  signerName: "Escriba el nombre de quien recibe.",
} as const;

export const receptionDecisions = ["accepted", "accepted_with_notes", "rejected"] as const;
export type ReceptionDecision = (typeof receptionDecisions)[number];

/** Firma como data URL PNG en base64; tope de 2 MB de texto. */
const signature = z
  .string(RECEPTION_MESSAGES.signature)
  .max(2_000_000)
  .regex(/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/, RECEPTION_MESSAGES.signature);

const optionalText = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().max(2000).optional(),
);

const base = z.object({
  orderId: z.uuid(),
  decision: z.enum(receptionDecisions),
  comment: optionalText,
  signature,
});

/** El comentario es obligatorio salvo con "Aceptado" (mismo check que la tabla). */
function requireComment<T extends { decision: ReceptionDecision; comment?: string }>(
  value: T,
  ctx: z.RefinementCtx,
) {
  if (value.decision !== "accepted" && !value.comment) {
    ctx.addIssue({ code: "custom", path: ["comment"], message: RECEPTION_MESSAGES.comment });
  }
}

export const remoteReceptionSchema = base
  .extend({ requestNext: z.boolean().default(false) })
  .superRefine(requireComment);

export const onsiteReceptionSchema = base
  .extend({
    signerName: z
      .string(RECEPTION_MESSAGES.signerName)
      .trim()
      .min(1, RECEPTION_MESSAGES.signerName)
      .max(200),
  })
  .superRefine(requireComment);

export type RemoteReceptionInput = z.input<typeof remoteReceptionSchema>;
export type OnsiteReceptionInput = z.input<typeof onsiteReceptionSchema>;

/** Convierte la firma validada (data URL PNG) en bytes. */
export function signatureBytes(dataUrl: string): Buffer {
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
}
