// Fuente de verdad de color en código (marca MDI aplicada a MMI, §7 del blueprint).
// `src/app/globals.css` repite estos mismos hex; la prueba de contraste lo comprueba.

export type ThemeTokens = {
  primary: string;
  primaryFg: string;
  accent: string;
  cta: string;
  link: string;
  background: string;
  surface: string;
  border: string;
  fg: string;
  fgMuted: string;
  fgSubtle: string;
  destructive: string;
  warning: string;
  warningFg: string;
  success: string;
  successFg: string;
  info: string;
  /** Orden fijo de series en gráficos (paletteFor de src/components/charts/chart-palette.ts). */
  chartSeries: readonly string[];
};

// Orden fijo de series en gráficos (§7). En oscuro, el mismo juego de colores empieza por los tonos que se leen
// sobre el fondo #0A1F36; el navy #0E2C4F queda fuera porque desaparece sobre ese fondo.
const lightChartSeries = [
  "#0E2C4F",
  "#1F9E7E",
  "#1A4576",
  "#3DBFA0",
  "#157A60",
  "#5C6478",
  "#8691A3",
] as const;
const darkChartSeries = ["#3DBFA0", "#1F9E7E", "#8691A3", "#157A60", "#5C6478", "#1A4576"] as const;

export const tokens: { light: ThemeTokens; dark: ThemeTokens } = {
  light: {
    primary: "#0E2C4F",
    primaryFg: "#FFFFFF",
    accent: "#1F9E7E",
    cta: "#157A60",
    link: "#1A4576",
    background: "#FAFAF7",
    surface: "#FFFFFF",
    border: "#E5E3DE",
    fg: "#0E2C4F",
    fgMuted: "#5C6478",
    fgSubtle: "#8691A3",
    destructive: "#B5473A",
    warning: "#B7791F",
    warningFg: "#8C5A14",
    success: "#1F9E7E",
    successFg: "#157A60",
    info: "#1A4576",
    chartSeries: lightChartSeries,
  },
  dark: {
    primary: "#3DBFA0",
    primaryFg: "#0A1F36",
    accent: "#3DBFA0",
    cta: "#3DBFA0",
    link: "#3DBFA0",
    background: "#0A1F36",
    surface: "#10263F",
    border: "#1A4576",
    fg: "#FAFAF7",
    fgMuted: "#8691A3",
    fgSubtle: "#5C6478",
    destructive: "#E07A6E",
    warning: "#E0A74F",
    warningFg: "#E0A74F",
    success: "#3DBFA0",
    successFg: "#3DBFA0",
    info: "#8691A3",
    chartSeries: darkChartSeries,
  },
};

// Alias de tokens.light.chartSeries para quien ya lo importaba.
export const chartSeries = lightChartSeries;

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const r = Number.parseInt(h.slice(0, 2), 16);
  const g = Number.parseInt(h.slice(2, 4), 16);
  const b = Number.parseInt(h.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

// Razón de contraste WCAG 2.2 entre dos colores hex de 6 dígitos (1 a 21).
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}
