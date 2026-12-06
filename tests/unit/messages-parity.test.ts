// @vitest-environment node
import { describe, expect, it } from "vitest";
import { resolveLocale } from "@/i18n/locale";
import catalog from "../../messages/catalog.json";

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") out[path] = value;
    else Object.assign(out, flatten(value, path));
  }
  return out;
}

describe("messages/catalog.json", () => {
  const es = flatten(catalog.es as Tree);
  const en = flatten(catalog.en as Tree);

  it("es y en tienen el mismo conjunto de claves", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
  });

  it("ninguna cadena está vacía", () => {
    const empty = [...Object.entries(es), ...Object.entries(en)].filter(
      ([, value]) => value.trim() === "",
    );
    expect(empty).toEqual([]);
  });
});

describe("resolveLocale", () => {
  it("devuelve es por defecto y en solo para en", () => {
    expect(resolveLocale(undefined)).toBe("es");
    expect(resolveLocale("fr")).toBe("es");
    expect(resolveLocale("es")).toBe("es");
    expect(resolveLocale("en")).toBe("en");
  });
});
