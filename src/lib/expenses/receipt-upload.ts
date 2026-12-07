// Envío del comprobante de un gasto: compresión → URL firmada → Storage → registro. Solo navegador.
import { compressImage } from "@/lib/images/compress";
import type { Result } from "@/lib/result";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export type ReceiptActions = {
  requestReceiptUpload: (input: {
    expenseId: string;
  }) => Promise<Result<{ path: string; token: string }>>;
  attachReceipt: (input: { expenseId: string; path: string }) => Promise<Result<{ id: string }>>;
};

/** Sube y registra la foto del comprobante. Devuelve false ante cualquier falla (se reintenta reenviando). */
export async function uploadReceipt(
  expenseId: string,
  file: Blob,
  actions: ReceiptActions,
): Promise<boolean> {
  try {
    const blob = await compressImage(file);
    const signed = await actions.requestReceiptUpload({ expenseId });
    if (!signed.ok) return false;
    const { error } = await getSupabaseBrowserClient()
      .storage.from("expense-receipts")
      .uploadToSignedUrl(signed.data.path, signed.data.token, blob, { contentType: "image/jpeg" });
    if (error) return false;
    return (await actions.attachReceipt({ expenseId, path: signed.data.path })).ok;
  } catch {
    // Imagen no compatible o la server action no respondió (red caída a mitad del envío).
    return false;
  }
}
