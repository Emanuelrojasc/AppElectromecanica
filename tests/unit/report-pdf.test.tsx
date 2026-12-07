// @vitest-environment node
import { describe, expect, it } from "vitest";
import { keepSignedPhotos, type ReportData, renderReport } from "@/lib/pdf/report-data";

// Datos de ejemplo escritos aquí, sin fotos remotas ni imágenes: el render no sale a la red.
function sample(overrides: Partial<ReportData> = {}): ReportData {
  return {
    locale: "es",
    kind: "draft",
    organization: {
      name: "Electromecánica Demo",
      legalName: "Electromecánica Demo S.A.",
      taxId: "3-101-000000",
      logoUrl: null,
    },
    order: {
      number: "OT-2026-000123",
      kind: "preventive",
      reason: null,
      scheduledAt: "2026-12-07T14:00:00Z",
      startedAt: "2026-12-07T14:30:00Z",
      finishedAt: "2026-12-07T17:15:00Z",
      generalNotes: "Bornes con sulfatación leve.",
    },
    client: {
      name: "Hospital Central",
      site: "Subestación norte",
      address: "Avenida 2, Carmen, San José",
    },
    equipment: [
      {
        label: "TR-001 · Patio de transformadores",
        type: "Transformador",
        measurements: [
          {
            name: "Tensión primaria",
            unit: "kV",
            value: "13.8",
            isOutOfRange: false,
            comment: null,
          },
          {
            name: "Resistencia de aislamiento",
            unit: "MΩ",
            value: "500",
            isOutOfRange: true,
            comment: null,
          },
          {
            name: "Temperatura de aceite",
            unit: "°C",
            value: null,
            isOutOfRange: false,
            comment: null,
          },
          {
            name: "Nivel de aceite",
            unit: null,
            value: "Normal",
            isOutOfRange: false,
            comment: null,
          },
        ],
      },
    ],
    safety: [
      { instruction: "Aplique bloqueo y etiquetado", isCritical: true, response: "Confirmado" },
      { instruction: "Verifique ausencia de tensión", isCritical: true, response: "Sí" },
    ],
    activities: ["Limpieza de bornes", "Ajuste de conexiones"],
    parts: [{ name: "Empaque de tapa", quantity: 2, unit: "unidades" }],
    photos: [],
    reception: {
      decision: "accepted_with_notes",
      signer: "Ana Rojas",
      comment: "Programar cambio de aceite.",
      signedAt: "2026-12-07T18:00:00Z",
      signatureUrl: null,
    },
    ...overrides,
  };
}

function header(buffer: Buffer): string {
  return buffer.subarray(0, 5).toString("latin1");
}

describe("MaintenanceReport", () => {
  it("genera un PDF en español y en inglés", async () => {
    for (const locale of ["es", "en"] as const) {
      const pdf = await renderReport(sample({ locale }));
      expect(header(pdf)).toBe("%PDF-");
      expect(pdf.length).toBeGreaterThan(1000);
    }
  });

  it("genera el PDF final sin fotos ni recepción", async () => {
    const pdf = await renderReport(sample({ kind: "final", photos: [], reception: null }));
    expect(header(pdf)).toBe("%PDF-");
  });
});

describe("keepSignedPhotos", () => {
  it("omite la ruta cuya firma falla y conserva la otra", async () => {
    const sign = async (path: string) => {
      if (path === "a.jpg") throw new Error("Object not found");
      return `https://example.test/${path}`;
    };
    await expect(keepSignedPhotos(["a.jpg", "b.jpg"], sign)).resolves.toEqual([
      "https://example.test/b.jpg",
    ]);
  });

  it("omite las rutas cuya firma devuelve null y respeta el orden", async () => {
    const sign = async (path: string) => (path === "b.jpg" ? null : `https://example.test/${path}`);
    await expect(keepSignedPhotos(["a.jpg", "b.jpg", "c.jpg"], sign)).resolves.toEqual([
      "https://example.test/a.jpg",
      "https://example.test/c.jpg",
    ]);
  });
});
