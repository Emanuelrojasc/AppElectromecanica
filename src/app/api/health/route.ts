import { NextResponse } from "next/server";

// Siempre dinámico: el smoke del build y los monitores necesitan una respuesta en vivo, no un prerender.
export const dynamic = "force-dynamic";

// Salud del proceso: no toca la base de datos.
export function GET() {
  return NextResponse.json({ ok: true, service: "mmi" });
}
