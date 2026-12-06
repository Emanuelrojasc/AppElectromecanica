import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Valores falsos y evidentes para las pruebas unitarias. Vitest no lee .env.local: ninguna prueba
// unitaria habla con Supabase real. Una prueba que necesite otro valor usa vi.stubEnv.
const FAKE_ENV: Record<string, string> = {
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key",
  NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3000",
  EMAIL_TRANSPORT: "log",
  RESEND_DEFAULT_FROM: "My Maintenance Intelligence <no-responder@mmi.test>",
  CRON_SECRET: "test-cron-secret",
};

for (const [key, value] of Object.entries(FAKE_ENV)) {
  process.env[key] = value;
}

afterEach(() => {
  cleanup();
});
