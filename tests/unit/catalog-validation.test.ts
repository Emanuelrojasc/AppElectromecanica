import { describe, expect, it } from "vitest";
import {
  CATALOG_MESSAGES,
  controlPointFormValues,
  controlPointSchema,
  equipmentTypeSchema,
  typeControlPointSchema,
} from "@/lib/validation/catalog";

function fieldErrors(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  return Object.fromEntries(
    (result.error?.issues ?? []).map((issue) => [String(issue.path[0]), issue.message]),
  );
}

describe("equipmentTypeSchema", () => {
  it("rechaza el código 'Transformador 2' y acepta 'tablero_electrico'", () => {
    const bad = equipmentTypeSchema.safeParse({ name: "Transformador", code: "Transformador 2" });
    expect(bad.success).toBe(false);
    expect(fieldErrors(bad)).toEqual({ code: CATALOG_MESSAGES.typeCode });

    const good = equipmentTypeSchema.safeParse({
      name: "Tablero eléctrico",
      code: "tablero_electrico",
    });
    expect(good.success).toBe(true);
  });

  it("exige el nombre", () => {
    expect(fieldErrors(equipmentTypeSchema.safeParse({ name: " ", code: "ups" }))).toEqual({
      name: CATALOG_MESSAGES.typeName,
    });
  });
});

describe("controlPointSchema", () => {
  it("un punto numérico con mínimo 10 y máximo 5 falla en maxValue", () => {
    const result = controlPointSchema.safeParse({
      name: "Temperatura",
      dataType: "number",
      minValue: 10,
      maxValue: 5,
    });
    expect(result.success).toBe(false);
    expect(fieldErrors(result)).toEqual({ maxValue: CATALOG_MESSAGES.range });
  });

  it("mínimo igual al máximo también falla", () => {
    const result = controlPointSchema.safeParse({
      name: "Tensión",
      dataType: "number",
      minValue: 5,
      maxValue: 5,
    });
    expect(fieldErrors(result)).toEqual({ maxValue: CATALOG_MESSAGES.range });
  });

  it("un punto de opción sin opciones falla en options", () => {
    const result = controlPointSchema.safeParse({
      name: "Nivel de aceite",
      dataType: "option",
      options: "",
    });
    expect(result.success).toBe(false);
    expect(fieldErrors(result)).toEqual({ options: CATALOG_MESSAGES.options });
  });

  it("lee las opciones separadas por comas, sin vacíos ni repetidos", () => {
    const result = controlPointSchema.parse({
      name: "Nivel",
      dataType: "option",
      options: "Normal, Bajo,, Alto, Bajo",
    });
    expect(result.options).toEqual(["Normal", "Bajo", "Alto"]);
  });

  it("descarta mínimo, máximo y opciones cuando no aplican al tipo de dato", () => {
    const result = controlPointSchema.parse({
      name: "Observaciones",
      dataType: "text",
      minValue: 10,
      maxValue: 5,
      options: ["A"],
    });
    expect(result).toMatchObject({
      dataType: "text",
      minValue: undefined,
      maxValue: undefined,
      options: undefined,
    });
  });

  it("lee el formulario: número con coma decimal y campos vacíos como ausentes", () => {
    const form = new FormData();
    form.set("name", "Resistencia de aislamiento");
    form.set("dataType", "number");
    form.set("unit", "MΩ");
    form.set("minValue", "1000,5");
    form.set("maxValue", "");
    const result = controlPointSchema.parse(controlPointFormValues(form));
    expect(result).toMatchObject({ minValue: 1000.5, maxValue: undefined, unit: "MΩ" });
  });

  it("un mínimo que no es número falla en minValue", () => {
    const result = controlPointSchema.safeParse({ name: "X", dataType: "number", minValue: "abc" });
    expect(fieldErrors(result)).toEqual({ minValue: CATALOG_MESSAGES.number });
  });

  it("rechaza un tipo de dato desconocido", () => {
    expect(fieldErrors(controlPointSchema.safeParse({ name: "X", dataType: "fecha" }))).toEqual({
      dataType: CATALOG_MESSAGES.dataType,
    });
  });
});

describe("typeControlPointSchema", () => {
  it("exige ids uuid y toma isNameplate como falso por defecto", () => {
    const ok = typeControlPointSchema.parse({
      equipmentTypeId: "aaaaaaaa-0000-4000-8000-000000000001",
      controlPointId: "bbbbbbbb-0000-4000-8000-000000000002",
    });
    expect(ok.isNameplate).toBe(false);
    expect(
      fieldErrors(typeControlPointSchema.safeParse({ equipmentTypeId: "x", controlPointId: "y" })),
    ).toEqual({
      equipmentTypeId: CATALOG_MESSAGES.equipmentType,
      controlPointId: CATALOG_MESSAGES.controlPoint,
    });
  });
});
