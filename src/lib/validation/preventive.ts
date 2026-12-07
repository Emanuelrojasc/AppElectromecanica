import { z } from "zod";

// Entradas de las acciones de sugerencias preventivas y avisos in-app (paso 39).
export const suggestionIdSchema = z.object({ id: z.uuid() });
export const notificationIdSchema = z.object({ id: z.uuid() });

export type SuggestionIdInput = z.input<typeof suggestionIdSchema>;
export type NotificationIdInput = z.input<typeof notificationIdSchema>;
