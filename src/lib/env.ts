import { z } from "zod";

// Único lector de process.env. Cada grupo se valida al llamarlo (lectura perezosa): una variable
// solo es obligatoria desde el paso que la consume, y el build no exige variables que no usa.

export class EnvError extends Error {
  readonly variables: string[];

  constructor(variables: string[]) {
    super(`Variables de entorno faltantes o inválidas: ${variables.join(", ")}`);
    this.name = "EnvError";
    this.variables = variables;
  }
}

/** Una cadena vacía cuenta como ausente. */
function value(raw: string | undefined): string | undefined {
  return raw === undefined || raw.trim() === "" ? undefined : raw;
}

function parseGroup<S extends z.ZodType>(schema: S, raw: Record<string, unknown>): z.output<S> {
  const result = schema.safeParse(raw);
  if (!result.success) {
    const names = result.error.issues.map((issue) => String(issue.path[0] ?? "desconocida"));
    throw new EnvError([...new Set(names)]);
  }
  return result.data;
}

const publicSupabaseSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
});

export type PublicSupabaseEnv = z.output<typeof publicSupabaseSchema>;

function rawPublicSupabase() {
  // Nombres literales: Next los incrusta en el bundle del navegador.
  return {
    NEXT_PUBLIC_SUPABASE_URL: value(process.env.NEXT_PUBLIC_SUPABASE_URL),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: value(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  };
}

export function publicSupabaseEnv(): PublicSupabaseEnv {
  return parseGroup(publicSupabaseSchema, rawPublicSupabase());
}

/** Igual que publicSupabaseEnv(), pero devuelve undefined en vez de lanzar (lo usa el proxy). */
export function readSupabasePublicEnv(): PublicSupabaseEnv | undefined {
  const result = publicSupabaseSchema.safeParse(rawPublicSupabase());
  return result.success ? result.data : undefined;
}

const serviceSchema = z.object({ SUPABASE_SERVICE_ROLE_KEY: z.string().min(1) });

export function serviceEnv(): z.output<typeof serviceSchema> {
  return parseGroup(serviceSchema, {
    SUPABASE_SERVICE_ROLE_KEY: value(process.env.SUPABASE_SERVICE_ROLE_KEY),
  });
}

const siteSchema = z.object({ NEXT_PUBLIC_SITE_URL: z.url() });

export function siteEnv(): z.output<typeof siteSchema> {
  return parseGroup(siteSchema, {
    NEXT_PUBLIC_SITE_URL: value(process.env.NEXT_PUBLIC_SITE_URL),
  });
}

const emailSchema = z
  .object({
    EMAIL_TRANSPORT: z.enum(["log", "resend"]).default("log"),
    RESEND_API_KEY: z.string().min(1).optional(),
    RESEND_DEFAULT_FROM: z.string().min(1),
  })
  .superRefine((env, ctx) => {
    if (env.EMAIL_TRANSPORT === "resend" && !env.RESEND_API_KEY) {
      ctx.addIssue({
        code: "custom",
        path: ["RESEND_API_KEY"],
        message: "Obligatoria con EMAIL_TRANSPORT=resend",
      });
    }
  });

export function emailEnv(): z.output<typeof emailSchema> {
  return parseGroup(emailSchema, {
    EMAIL_TRANSPORT: value(process.env.EMAIL_TRANSPORT),
    RESEND_API_KEY: value(process.env.RESEND_API_KEY),
    RESEND_DEFAULT_FROM: value(process.env.RESEND_DEFAULT_FROM),
  });
}

const cronSchema = z.object({ CRON_SECRET: z.string().min(16) });

export function cronEnv(): z.output<typeof cronSchema> {
  return parseGroup(cronSchema, { CRON_SECRET: value(process.env.CRON_SECRET) });
}

const logSchema = z.object({
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
});

export function logEnv(): z.output<typeof logSchema> {
  return parseGroup(logSchema, { LOG_LEVEL: value(process.env.LOG_LEVEL) });
}

/** VERCEL_ENV la fija Vercel; en local y en CI no existe, así que vale false. */
export function isProduction(): boolean {
  return process.env.VERCEL_ENV === "production";
}
