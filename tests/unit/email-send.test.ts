// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";

const send = vi.fn();
const ResendMock = vi.fn(function Resend(this: { emails: { send: typeof send } }) {
  this.emails = { send };
});

vi.mock("resend", () => ({ Resend: ResendMock }));

const { deliverPendingNotifications, sendEmail } = await import("@/lib/email/send");

const message = { to: "lider@demo.mmi.test", subject: "Asunto", html: "<p>Hola</p>", text: "Hola" };

type Row = {
  id: string;
  type: string;
  payload: unknown;
  delivery_attempts: number;
  recipient: { email: string | null; locale: string | null } | null;
  organization: null;
};

/** Cliente admin simulado: la lectura devuelve `rows`; cada update queda registrado en `updates`. */
function fakeAdmin(rows: Row[]) {
  const updates: { id: string; values: Record<string, unknown> }[] = [];
  const select = {
    eq: () => select,
    in: () => select,
    lt: () => select,
    order: () => select,
    limit: () => Promise.resolve({ data: rows, error: null }),
  };
  const client = {
    from: (table: string) => {
      expect(table).toBe("notifications");
      return {
        select: () => select,
        update: (values: Record<string, unknown>) => ({
          eq: (_column: string, id: string) => {
            updates.push({ id, values });
            return Promise.resolve({ error: null });
          },
        }),
      };
    },
  };
  return { admin: client as unknown as SupabaseClient<Database>, updates };
}

describe("sendEmail", () => {
  beforeEach(() => {
    send.mockReset();
    ResendMock.mockClear();
    vi.spyOn(console, "info").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("con EMAIL_TRANSPORT=log no instancia Resend y devuelve id log", async () => {
    vi.stubEnv("EMAIL_TRANSPORT", "log");
    const result = await sendEmail(message);
    expect(result).toEqual({ ok: true, id: "log" });
    expect(ResendMock).not.toHaveBeenCalled();
    expect(console.info).toHaveBeenCalledWith(
      JSON.stringify({ event: "email.log", to: message.to, subject: message.subject }),
    );
  });

  it("con resend y clave llama emails.send con to y subject", async () => {
    vi.stubEnv("EMAIL_TRANSPORT", "resend");
    vi.stubEnv("RESEND_API_KEY", "re_test");
    send.mockResolvedValue({ data: { id: "email-1" }, error: null });

    const result = await sendEmail(message);

    expect(result).toEqual({ ok: true, id: "email-1" });
    expect(ResendMock).toHaveBeenCalledWith("re_test");
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ to: message.to, subject: message.subject }),
    );
  });

  it("un error de Resend devuelve ok: false", async () => {
    vi.stubEnv("EMAIL_TRANSPORT", "resend");
    vi.stubEnv("RESEND_API_KEY", "re_test");
    send.mockResolvedValue({ data: null, error: { name: "validation_error", message: "x" } });

    const result = await sendEmail(message);

    expect(result.ok).toBe(false);
  });
});

describe("deliverPendingNotifications", () => {
  beforeEach(() => {
    send.mockReset();
    vi.stubEnv("EMAIL_TRANSPORT", "resend");
    vi.stubEnv("RESEND_API_KEY", "re_test");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("marca sent y failed según el resultado e incrementa delivery_attempts en ambos", async () => {
    send
      .mockResolvedValueOnce({ data: { id: "email-ok" }, error: null })
      .mockResolvedValueOnce({ data: null, error: { name: "application_error", message: "x" } });
    const { admin, updates } = fakeAdmin([
      {
        id: "n-ok",
        type: "fault_report",
        payload: {},
        delivery_attempts: 0,
        recipient: { email: "lider@demo.mmi.test", locale: "es" },
        organization: null,
      },
      {
        id: "n-fail",
        type: "fault_report",
        payload: {},
        delivery_attempts: 1,
        recipient: { email: "admin@demo.mmi.test", locale: "en" },
        organization: null,
      },
    ]);

    const sent = await deliverPendingNotifications(admin);

    expect(sent).toBe(1);
    expect(updates).toEqual([
      { id: "n-ok", values: { delivery_status: "sent", delivery_attempts: 1 } },
      { id: "n-fail", values: { delivery_status: "failed", delivery_attempts: 2 } },
    ]);
    expect(send).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ to: "lider@demo.mmi.test", subject: "Nuevo reporte de falla" }),
    );
    expect(send).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ to: "admin@demo.mmi.test", subject: "New fault report" }),
    );
  });

  it("usa subject, html y text del payload cuando los trae", async () => {
    send.mockResolvedValue({ data: { id: "email-1" }, error: null });
    const { admin } = fakeAdmin([
      {
        id: "n-1",
        type: "quote_pending",
        payload: { subject: "Cotización COT-1", html: "<p>Ver</p>", text: "Ver" },
        delivery_attempts: 0,
        recipient: { email: "cliente.jefe@demo.mmi.test", locale: "es" },
        organization: null,
      },
    ]);

    await deliverPendingNotifications(admin);

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ subject: "Cotización COT-1", html: "<p>Ver</p>", text: "Ver" }),
    );
  });
});
