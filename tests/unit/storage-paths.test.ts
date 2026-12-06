import { describe, expect, it } from "vitest";
import {
  importPath,
  orderPhotoPath,
  orgAssetPath,
  quotePdfPath,
  receiptPath,
  reportPath,
  signaturePath,
} from "@/lib/storage/paths";

const ORG = "aaaaaaaa-0000-4000-8000-000000000001";
const ORDER = "11111111-1111-4111-8111-111111111111";
const CLIENT = "cccccccc-0000-4000-8000-000000000001";
const ID = "22222222-2222-4222-8222-222222222222";

const builders: [string, () => string][] = [
  ["orgAssetPath", () => orgAssetPath(ORG, "logo.png")],
  ["orderPhotoPath", () => orderPhotoPath(ORG, ORDER, ID, "jpg")],
  ["signaturePath", () => signaturePath(ORG, ORDER, ID)],
  ["receiptPath", () => receiptPath(ORG, ORDER, ID, "jpg")],
  ["reportPath", () => reportPath(ORG, CLIENT, ORDER, 2, "es")],
  ["quotePdfPath", () => quotePdfPath(ORG, CLIENT, ID)],
  ["importPath", () => importPath(ORG, ID, ID, "xlsx")],
];

describe("rutas de Storage", () => {
  it.each(builders)("%s pone el organization_id como primer segmento", (_name, build) => {
    const path = build();
    expect(path.split("/")[0]).toBe(ORG);
    expect(path).not.toMatch(/\/\/|\.\.|^\//);
  });

  it("arma las rutas esperadas", () => {
    expect(orderPhotoPath(ORG, ORDER, ID, "JPG")).toBe(`${ORG}/${ORDER}/${ID}.jpg`);
    expect(signaturePath(ORG, ORDER, ID)).toBe(`${ORG}/${ORDER}/${ID}.png`);
    expect(reportPath(ORG, CLIENT, ORDER, 3, "en")).toBe(`${ORG}/${CLIENT}/${ORDER}/v3-en.pdf`);
    expect(quotePdfPath(ORG, CLIENT, ID)).toBe(`${ORG}/${CLIENT}/${ID}.pdf`);
  });

  it.each([
    ["con /", "abc/def"],
    ["con ..", ".."],
    ["con .. dentro", "abc..def"],
    ["con \\", "abc\\def"],
    ["vacío", ""],
  ])("orderPhotoPath rechaza un id de orden %s", (_label, order) => {
    expect(() => orderPhotoPath(ORG, order, ID, "jpg")).toThrow("invalid path segment");
  });

  it("rechaza una organización inválida en cualquier builder", () => {
    expect(() => orgAssetPath("../otra", "logo.png")).toThrow("invalid path segment");
    expect(() => importPath("", ID, ID, "csv")).toThrow("invalid path segment");
  });

  it("rechaza extensiones, versiones e idiomas inválidos", () => {
    expect(() => receiptPath(ORG, ORDER, ID, "j/pg")).toThrow("invalid path segment");
    expect(() => importPath(ORG, ID, ID, "tar.gz")).toThrow("invalid path segment");
    expect(() => reportPath(ORG, CLIENT, ORDER, 0, "es")).toThrow("invalid path segment");
    expect(() => reportPath(ORG, CLIENT, ORDER, 1.5, "es")).toThrow("invalid path segment");
  });
});
