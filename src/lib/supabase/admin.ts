// Solo en el servidor. Nunca importar desde un componente cliente.
// Cliente con la service role: ignora RLS. Úselo solo después de verificar el permiso del usuario y
// solo desde src/server/**, src/app/api/**, src/lib/email/**, src/lib/pdf/** o src/lib/rate-limit.ts.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicSupabaseEnv, serviceEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

export function createSupabaseAdminClient(): SupabaseClient<Database> {
  if (typeof window !== "undefined") {
    throw new Error("createSupabaseAdminClient solo puede usarse en el servidor.");
  }
  return createClient<Database>(
    publicSupabaseEnv().NEXT_PUBLIC_SUPABASE_URL,
    serviceEnv().SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
