// Totales de cotización y formato de montos (paso 53). Sin imports con alias: los specs E2E lo importan en relativo.

export type QuoteItemAmount = { quantity: number; unitPrice: number; isTaxExempt: boolean };
export type QuoteTotals = { subtotal: number; tax: number; total: number };
type MoneyLocale = "es" | "en";

/** Valor con hasta 2 decimales → entero en centésimas, sin errores de coma flotante. */
function toHundredths(value: number): bigint {
  return BigInt(Math.round(value * 100));
}

/** División entera redondeando la mitad hacia arriba (n ≥ 0), como round() de numeric en Postgres. */
function roundDiv(n: bigint, d: bigint): bigint {
  return (n * 2n + d) / (2n * d);
}

/**
 * Misma fórmula que private.quote_totals (§4.12): subtotal = round(Σ cantidad × precio, 2); tax = round(Σ de los
 * ítems gravados × taxRate / 100, 2); total = subtotal + tax. Se redondea por suma, no por ítem.
 */
export function computeQuoteTotals(items: QuoteItemAmount[], taxRate: number): QuoteTotals {
  // Cantidad y precio en centésimas: cada producto queda en diezmilésimas exactas.
  let all = 0n;
  let taxable = 0n;
  for (const item of items) {
    const line = toHundredths(item.quantity) * toHundredths(item.unitPrice);
    all += line;
    if (!item.isTaxExempt) taxable += line;
  }
  const subtotalCents = roundDiv(all, 100n);
  // taxable (1e-4) × tasa en centésimas (1e-2) / 100 → céntimos: dividir entre 1e6 · 1e2 / 1e2.
  const taxCents = roundDiv(taxable * toHundredths(taxRate), 1_000_000n);
  return {
    subtotal: Number(subtotalCents) / 100,
    tax: Number(taxCents) / 100,
    total: Number(subtotalCents + taxCents) / 100,
  };
}

/** Monto con símbolo de moneda: "es" usa es-CR (₡ para CRC), "en" usa en-US. */
export function formatMoney(
  amount: number,
  currency: string,
  locale: MoneyLocale | string,
): string {
  return new Intl.NumberFormat(locale === "en" ? "en-US" : "es-CR", {
    style: "currency",
    currency,
  }).format(amount);
}
