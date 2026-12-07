import { describe, expect, it } from "vitest";
import { computeQuoteTotals, formatMoney } from "@/lib/money/tax";

// La fórmula de §4.12 calculada aquí, aparte de la implementación.
const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

describe("computeQuoteTotals", () => {
  it("2 × 1000 gravado + 1 × 500 exento al 13 % da los mismos valores que la fórmula de §4.12", () => {
    const subtotal = round2(2 * 1000 + 1 * 500);
    const tax = round2((2 * 1000 * 13) / 100);
    expect(
      computeQuoteTotals(
        [
          { quantity: 2, unitPrice: 1000, isTaxExempt: false },
          { quantity: 1, unitPrice: 500, isTaxExempt: true },
        ],
        13,
      ),
    ).toEqual({ subtotal, tax, total: subtotal + tax });
  });

  it("redondea por suma, no por ítem", () => {
    // Por ítem: 0,33 × 13 % = 0,0429 → 0,04, y 3 × 0,04 = 0,12. Por suma: 0,99 × 13 % = 0,1287 → 0,13.
    const items = Array.from({ length: 3 }, () => ({
      quantity: 1,
      unitPrice: 0.33,
      isTaxExempt: false,
    }));
    expect(computeQuoteTotals(items, 13)).toEqual({ subtotal: 0.99, tax: 0.13, total: 1.12 });
  });

  it("redondea la mitad hacia arriba como numeric de Postgres", () => {
    // 1 × 0,50 al 1 % = 0,005 → 0,01.
    expect(computeQuoteTotals([{ quantity: 1, unitPrice: 0.5, isTaxExempt: false }], 1)).toEqual({
      subtotal: 0.5,
      tax: 0.01,
      total: 0.51,
    });
  });

  it("sin ítems todo es cero", () => {
    expect(computeQuoteTotals([], 13)).toEqual({ subtotal: 0, tax: 0, total: 0 });
  });

  it("con cantidades decimales no arrastra errores de coma flotante", () => {
    // 1,1 × 0,1 = 0,11 (en coma flotante sería 0,11000000000000001).
    expect(computeQuoteTotals([{ quantity: 1.1, unitPrice: 0.1, isTaxExempt: true }], 13)).toEqual({
      subtotal: 0.11,
      tax: 0,
      total: 0.11,
    });
  });
});

describe("formatMoney", () => {
  it('formatMoney(1500, "CRC", "es") contiene "₡"', () => {
    expect(formatMoney(1500, "CRC", "es")).toContain("₡");
  });

  it("en inglés y dólares usa el símbolo $", () => {
    expect(formatMoney(1500, "USD", "en")).toBe("$1,500.00");
  });
});
