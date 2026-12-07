import { afterEach, describe, expect, it, vi } from "vitest";
import {
  costaRicaToday,
  EXPENSE_MESSAGES,
  expenseSchema,
  reviewSchema,
} from "@/lib/validation/expenses";

const valid = {
  workOrderId: "11111111-1111-4111-8111-111111111111",
  categoryId: "22222222-2222-4222-8222-222222222222",
  spentOn: "2026-02-28",
  vendor: "",
  amount: "15000",
  currency: "CRC",
  notes: "",
  reimbursable: true,
  billable: false,
  clientRequestId: "33333333-3333-4333-8333-333333333333",
};

/** Campos con error en el resultado de safeParse. */
function errorFields(result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) {
  return (result.error?.issues ?? []).map((issue) => issue.path.join("."));
}

describe("expenseSchema", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("acepta un gasto válido y convierte el monto con coma decimal", () => {
    const result = expenseSchema.safeParse({ ...valid, amount: "1 250,50" });
    expect(result.success).toBe(true);
    expect(result.data?.amount).toBe(1250.5);
    expect(result.data?.vendor).toBeUndefined();
  });

  it.each(["0", "0.00", "-5"])("rechaza el monto %s con un error en amount", (amount) => {
    const result = expenseSchema.safeParse({ ...valid, amount });
    expect(result.success).toBe(false);
    expect(errorFields(result)).toEqual(["amount"]);
    expect(result.error?.issues[0]?.message).toBe(EXPENSE_MESSAGES.amount);
  });

  it("rechaza un monto con 3 decimales con un error en amount", () => {
    const result = expenseSchema.safeParse({ ...valid, amount: "10.125" });
    expect(result.success).toBe(false);
    expect(errorFields(result)).toEqual(["amount"]);
  });

  it("rechaza una fecha futura en Costa Rica con un error en spentOn", () => {
    // 2026-03-01 03:00 UTC = 2026-02-28 21:00 en Costa Rica: el 1 de marzo todavía es futuro.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-03-01T03:00:00Z"));
    expect(costaRicaToday()).toBe("2026-02-28");

    expect(expenseSchema.safeParse({ ...valid, spentOn: "2026-02-28" }).success).toBe(true);
    const result = expenseSchema.safeParse({ ...valid, spentOn: "2026-03-01" });
    expect(result.success).toBe(false);
    expect(errorFields(result)).toEqual(["spentOn"]);
    expect(result.error?.issues[0]?.message).toBe(EXPENSE_MESSAGES.spentOn);
  });

  it("rechaza una fecha que no existe con un error en spentOn", () => {
    const result = expenseSchema.safeParse({ ...valid, spentOn: "2026-02-30" });
    expect(result.success).toBe(false);
    expect(errorFields(result)).toContain("spentOn");
  });

  it("rechaza una moneda que no es CRC ni USD", () => {
    const result = expenseSchema.safeParse({ ...valid, currency: "EUR" });
    expect(errorFields(result)).toEqual(["currency"]);
  });
});

describe("reviewSchema", () => {
  const expenseId = "44444444-4444-4444-8444-444444444444";

  it("acepta una aprobación sin motivo", () => {
    expect(reviewSchema.safeParse({ expenseId, decision: "approved" }).success).toBe(true);
  });

  it.each([undefined, "", "   "])(
    "rechaza un rechazo con motivo %j con un error en reason",
    (reason) => {
      const result = reviewSchema.safeParse({ expenseId, decision: "rejected", reason });
      expect(result.success).toBe(false);
      expect(errorFields(result)).toEqual(["reason"]);
      expect(result.error?.issues[0]?.message).toBe(EXPENSE_MESSAGES.reason);
    },
  );

  it("acepta un rechazo con motivo", () => {
    const result = reviewSchema.safeParse({
      expenseId,
      decision: "rejected",
      reason: " Falta el comprobante ",
    });
    expect(result.success).toBe(true);
    expect(result.data?.reason).toBe("Falta el comprobante");
  });
});
