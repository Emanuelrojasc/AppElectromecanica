// Semáforo de vida útil de un componente (paso 61). Lo replica la vista analytics_vida_util (paso 64): los umbrales
// se comparan contra el porcentaje ya redondeado a 1 decimal, el mismo que se muestra.

export type LifespanLevel = "green" | "yellow" | "red" | "unknown";

export type LifespanInput = {
  installedOn: string | null | undefined;
  lifeReferenceDate: string | null | undefined;
  expectedLifeYears: number | null | undefined;
  /** Hoy (YYYY-MM-DD) en America/Costa_Rica. */
  today: string;
  warnPct?: number;
  criticalPct?: number;
};

export type LifespanStatus = {
  level: LifespanLevel;
  pctConsumed?: number;
  estimatedReplacement?: string;
  levelLabel: { es: string; en: string };
};

export const DEFAULT_WARN_PCT = 70;
export const DEFAULT_CRITICAL_PCT = 90;
const DAYS_PER_YEAR = 365.25;
const MS_PER_DAY = 86_400_000;

export const LIFESPAN_LABELS: Record<LifespanLevel, { es: string; en: string }> = {
  green: { es: "Verde – en vida útil", en: "Green – within service life" },
  yellow: { es: "Amarillo – planificar reemplazo", en: "Yellow – plan replacement" },
  red: { es: "Rojo – reemplazo recomendado", en: "Red – replacement recommended" },
  unknown: { es: "Sin datos", en: "No data" },
};

/** YYYY-MM-DD → milisegundos UTC; null si no es una fecha válida. */
function toUtc(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isNaN(ms) ? null : ms;
}

/** Suma años (admite fracciones, en meses enteros) a una fecha; el día se ajusta al último del mes si no existe. */
export function addYears(date: string, years: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const totalMonths = y * 12 + (m - 1) + Math.round(years * 12);
  const year = Math.floor(totalMonths / 12);
  const month = totalMonths % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const result = new Date(Date.UTC(year, month, Math.min(d, lastDay)));
  return result.toISOString().slice(0, 10);
}

/**
 * Referencia = lifeReferenceDate ?? installedOn. Sin referencia o sin vida útil → "unknown".
 * pctConsumed = días transcurridos / (vida × 365.25) × 100, redondeado a 1 decimal.
 * green < warnPct ≤ yellow < criticalPct ≤ red.
 */
export function lifespanStatus(input: LifespanInput): LifespanStatus {
  const warnPct = input.warnPct ?? DEFAULT_WARN_PCT;
  const criticalPct = input.criticalPct ?? DEFAULT_CRITICAL_PCT;
  const reference = input.lifeReferenceDate || input.installedOn;
  const life = input.expectedLifeYears;
  const referenceMs = reference ? toUtc(reference) : null;
  const todayMs = toUtc(input.today);
  if (!reference || referenceMs === null || todayMs === null || !life || life <= 0) {
    return { level: "unknown", levelLabel: LIFESPAN_LABELS.unknown };
  }

  const elapsedDays = Math.round((todayMs - referenceMs) / MS_PER_DAY);
  const pctConsumed = Math.round((elapsedDays / (life * DAYS_PER_YEAR)) * 1000) / 10;
  const level: LifespanLevel =
    pctConsumed >= criticalPct ? "red" : pctConsumed >= warnPct ? "yellow" : "green";
  return {
    level,
    pctConsumed,
    estimatedReplacement: addYears(reference, life),
    levelLabel: LIFESPAN_LABELS[level],
  };
}
