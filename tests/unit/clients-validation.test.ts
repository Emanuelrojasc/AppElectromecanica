import { describe, expect, it } from "vitest";
import { clientFormValues, clientSchema, digitsOnly } from "@/lib/validation/clients";

const base = { tradeName: "Hospital Central", idType: "juridica", idNumber: "3101000001" };

function fieldErrors(input: Record<string, unknown>): Record<string, string[]> {
  const result = clientSchema.safeParse(input);
  if (result.success) return {};
  const errors: Record<string, string[]> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0]);
    errors[key] = [...(errors[key] ?? []), issue.message];
  }
  return errors;
}

describe("clientSchema", () => {
  it.each([
    ["física con 9 dígitos", "fisica", "101110111"],
    ["jurídica con 10 dígitos", "juridica", "3101123456"],
    ["DIMEX con 11 dígitos", "dimex", "15581234567"],
    ["DIMEX con 12 dígitos", "dimex", "155812345678"],
    ["NITE con 10 dígitos", "nite", "4000123456"],
  ])("acepta %s", (_label, idType, idNumber) => {
    expect(clientSchema.safeParse({ ...base, idType, idNumber }).success).toBe(true);
  });

  it("rechaza una cédula física de 8 dígitos con error en idNumber", () => {
    const errors = fieldErrors({ ...base, idType: "fisica", idNumber: "10111011" });
    expect(errors.idNumber).toEqual(["Cédula física: 9 dígitos."]);
  });

  it("rechaza una cédula jurídica con letras con error en idNumber", () => {
    const errors = fieldErrors({ ...base, idType: "juridica", idNumber: "3101ABC123" });
    expect(errors.idNumber).toEqual(["Cédula jurídica: 10 dígitos."]);
  });

  it("rechaza un nombre comercial vacío con error en tradeName", () => {
    const errors = fieldErrors({ ...base, tradeName: "   " });
    expect(errors.tradeName).toBeDefined();
    expect(Object.keys(errors)).toEqual(["tradeName"]);
  });

  it("rechaza un correo de facturación inválido con error en billingEmail", () => {
    const errors = fieldErrors({ ...base, billingEmail: "no-es-correo" });
    expect(errors.billingEmail).toEqual(["Escriba un correo de facturación válido."]);
  });

  it("acepta correo y teléfono vacíos como ausentes", () => {
    const result = clientSchema.safeParse({ ...base, billingEmail: "", phone: "" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.billingEmail).toBeUndefined();
      expect(result.data.phone).toBeUndefined();
      expect(result.data.preferredLocale).toBe("es");
    }
  });

  it("rechaza un teléfono que no tiene 8 dígitos", () => {
    expect(fieldErrors({ ...base, phone: "2222" }).phone).toEqual(["Teléfono: 8 dígitos."]);
  });

  it("rechaza un tipo de identificación desconocido", () => {
    expect(fieldErrors({ ...base, idType: "pasaporte" }).idType).toBeDefined();
  });
});

describe("normalización del formulario", () => {
  it("digitsOnly quita guiones y espacios", () => {
    expect(digitsOnly("3-101-123 456")).toBe("3101123456");
  });

  it("clientFormValues entrega la cédula sin guiones lista para validar", () => {
    const form = new FormData();
    form.set("tradeName", "Planta");
    form.set("idType", "fisica");
    form.set("idNumber", "1-0111-0111");
    form.set("phone", "2222-0001");
    const values = clientFormValues(form);
    expect(values.idNumber).toBe("101110111");
    expect(values.phone).toBe("22220001");
    expect(clientSchema.safeParse(values).success).toBe(true);
  });
});
