"use client";

import { useTheme } from "next-themes";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Locale } from "@/i18n/locale";
import { type OrderStatus, statusLabel } from "@/lib/orders/state-machine";
import { paletteFor } from "./chart-palette";

export type OrdersByStatusDatum = { status: OrderStatus; count: number };

type Props = {
  data: OrdersByStatusDatum[];
  locale: Locale;
  /** Descripción del gráfico para lectores de pantalla. */
  ariaLabel: string;
  labels: { status: string; count: string };
};

/** Barras de órdenes por estado con la paleta del tema y una tabla oculta con los mismos datos. */
export function OrdersByStatus({ data, locale, ariaLabel, labels }: Props) {
  const { resolvedTheme } = useTheme();
  const colors = paletteFor(data.length, resolvedTheme === "dark" ? "dark" : "light");
  const rows = data.map((row) => ({ ...row, label: statusLabel[row.status][locale] }));

  return (
    <figure className="m-0 flex min-w-0 flex-col gap-3">
      <div role="img" aria-label={ariaLabel} className="h-72 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="label"
              interval={0}
              angle={-30}
              textAnchor="end"
              height={72}
              tick={{ fill: "var(--fg-muted)", fontSize: 12 }}
            />
            <YAxis
              allowDecimals={false}
              width={32}
              tick={{ fill: "var(--fg-muted)", fontSize: 12 }}
            />
            <Tooltip
              cursor={{ fill: "var(--border)", opacity: 0.4 }}
              formatter={(value) => [value, labels.count]}
              contentStyle={{
                background: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                color: "var(--fg)",
              }}
            />
            <Bar dataKey="count" radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {rows.map((row, index) => (
                <Cell key={row.status} fill={colors[index]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* Envuelta en un div: una tabla ignora el ancho de 1 px de sr-only y desbordaría a 375 px. */}
      <div className="sr-only">
        <table>
          <caption>{ariaLabel}</caption>
          <thead>
            <tr>
              <th scope="col">{labels.status}</th>
              <th scope="col">{labels.count}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.status}>
                <th scope="row">{row.label}</th>
                <td>{row.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
