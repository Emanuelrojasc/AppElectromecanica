import { tokens } from "@/lib/design/tokens";

export type ChartMode = "light" | "dark";

/**
 * Primeros `n` colores de la serie de gráficos del tema, en orden. Si `n` supera la paleta, vuelve a empezar
 * desde el primer color. `n` no entero o negativo se trata como su parte entera, con mínimo 0.
 */
export function paletteFor(n: number, mode: ChartMode = "light"): string[] {
  const series = tokens[mode].chartSeries;
  const count = Math.max(0, Math.floor(n));
  return Array.from({ length: count }, (_, index) => series[index % series.length] as string);
}
