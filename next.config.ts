import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/** Cabeceras de seguridad para toda respuesta (paso 70). Cámara y GPS solo para el propio sitio (app del técnico). */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  cacheComponents: false,
  poweredByHeader: false,
  // Reporte de falla: hasta 3 fotos de 5 MB por server action (paso 41).
  experimental: {
    serverActions: { bodySizeLimit: "16mb" },
    proxyClientMaxBodySize: "16mb",
  },
  // Las fuentes de src/app/fonts viajan con las funciones que generan PDF en Vercel.
  outputFileTracingIncludes: {
    "/api/v1/orders/[id]/report": ["./src/app/fonts/**"],
    "/api/v1/quotes/[id]/pdf": ["./src/app/fonts/**"],
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default withNextIntl(nextConfig);
