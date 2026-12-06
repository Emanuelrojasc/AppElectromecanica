import { createServerClient } from "@supabase/ssr";
import type { EmailOtpType } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { publicSupabaseEnv, siteEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

const querySchema = z.object({
  code: z.string().min(1).optional(),
  token_hash: z.string().min(1).optional(),
  type: z.enum(["invite", "recovery", "email"]).optional(),
  next: z.string().optional(),
});

/**
 * Solo destinos del mismo origen: una ruta que empieza con "/" (no "//" ni "/\"), o una URL absoluta
 * del propio sitio (la plantilla de invitación pasa {{ .RedirectTo }}, que es absoluta). Cualquier
 * otra cosa → /dashboard.
 */
function safeNext(next: string | undefined): string {
  if (!next) return "/dashboard";
  if (next.startsWith("/")) {
    return next.startsWith("//") || next.startsWith("/\\") ? "/dashboard" : next;
  }
  try {
    const target = new URL(next);
    const site = new URL(siteEnv().NEXT_PUBLIC_SITE_URL);
    return target.origin === site.origin ? `${target.pathname}${target.search}` : "/dashboard";
  } catch {
    return "/dashboard";
  }
}

/**
 * Redirección con Location relativo: se queda en el mismo host que pidió el navegador, que es
 * donde quedan las cookies de la sesión (request.url puede traer otro host detrás de un proxy).
 */
function seeOther(path: string) {
  return new NextResponse(null, { status: 303, headers: { Location: path } });
}

function invalidLink() {
  return seeOther("/forgot-password?error=link_invalid");
}

/** Confirma enlaces de correo (recuperación, invitación, verificación) y abre la sesión. */
export async function GET(request: NextRequest) {
  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return invalidLink();
  const { code, token_hash, type, next } = parsed.data;
  if (!code && !(token_hash && type)) return invalidLink();

  // Las cookies de la sesión nueva se escriben en la misma respuesta de redirección.
  const response = seeOther(safeNext(next));
  const env = publicSupabaseEnv();
  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : await supabase.auth.verifyOtp({
        token_hash: token_hash ?? "",
        type: type as EmailOtpType,
      });

  return error ? invalidLink() : response;
}
