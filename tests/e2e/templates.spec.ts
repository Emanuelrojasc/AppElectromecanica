import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { login, ORG_A, supabaseAdmin, USERS } from "./helpers";

// Datos propios del spec: no toca la plantilla sembrada "Transformador – preventivo".
const suffix = randomUUID();
const TYPE_NAME = `E2E-${suffix}`;
// equipment_types.code exige ^[a-z_]+$: el uuid se pasa a letras (dígito d → letra a+d).
const TYPE_CODE = `e_e_${suffix.replace(/-/g, "").replace(/\d/g, (d) => "abcdefghij"[Number(d)] ?? "a")}`;
const TEMPLATE_NAME = `Plantilla E2E ${suffix.slice(0, 8)}`;

let activeId = "";

function unwrap<R>(result: { data: unknown; error: { message: string } | null }, what: string): R {
  if (result.error || result.data === null || result.data === undefined)
    throw new Error(`${what}: ${result.error?.message ?? "sin datos"}`);
  return result.data as R;
}

test.beforeAll(async () => {
  const admin = supabaseAdmin();
  const type = unwrap<{ id: string }>(
    await admin
      .from("equipment_types")
      .insert({ organization_id: ORG_A, name: TYPE_NAME, code: TYPE_CODE })
      .select("id")
      .single(),
    "tipo de equipo",
  );
  const seededTemplate = unwrap<{ id: string }>(
    await admin
      .from("maintenance_templates")
      .select("id")
      .eq("organization_id", ORG_A)
      .eq("name", "Transformador – preventivo")
      .eq("status", "active")
      .single(),
    "plantilla sembrada",
  );
  const firstStep = unwrap<{ control_point_id: string }>(
    await admin
      .from("maintenance_template_steps")
      .select("control_point_id")
      .eq("template_id", seededTemplate.id)
      .eq("position", 1)
      .single(),
    "primer paso sembrado",
  );
  const template = unwrap<{ id: string }>(
    await admin
      .from("maintenance_templates")
      .insert({ organization_id: ORG_A, equipment_type_id: type.id, name: TEMPLATE_NAME })
      .select("id")
      .single(),
    "plantilla E2E",
  );
  unwrap(
    await admin
      .from("maintenance_template_steps")
      .insert({
        organization_id: ORG_A,
        template_id: template.id,
        position: 1,
        control_point_id: firstStep.control_point_id,
        instruction: "Paso inicial E2E",
      })
      .select("id"),
    "paso inicial",
  );
  unwrap(
    await admin
      .from("maintenance_templates")
      .update({ status: "active" })
      .eq("id", template.id)
      .select("id"),
    "activar plantilla",
  );
  activeId = template.id;
});

test.describe("plantillas de checklist", () => {
  test("el líder abre la versión activa y el editor de pasos está deshabilitado", async ({
    page,
  }) => {
    await login(page, USERS.leader);
    await page.goto(`/catalog/templates/${activeId}`);

    const editor = page.getByRole("region", { name: "Pasos" });
    await expect(
      editor.getByText("Solo lectura: las versiones publicadas no se editan."),
    ).toBeVisible();
    await expect(editor.getByLabel("Instrucción").first()).toBeDisabled();
    await expect(editor.getByRole("button", { name: "Guardar pasos" })).toBeDisabled();
    await expect(editor.getByRole("button", { name: "Agregar paso" })).toBeDisabled();
  });

  test("crear borrador, agregar un paso y publicar deja la versión 2 activa", async ({ page }) => {
    await login(page, USERS.leader);
    await page.goto(`/catalog/templates/${activeId}`);
    await page.getByRole("button", { name: "Crear borrador" }).click();
    await expect(page.getByText("Borrador", { exact: true })).toBeVisible();
    await expect(page.getByText("Versión 2")).toBeVisible();

    const editor = page.getByRole("region", { name: "Pasos" });
    await editor.getByRole("button", { name: "Agregar paso" }).click();
    const step2 = editor.getByRole("listitem", { name: "Paso 2" });
    await step2.getByLabel("Instrucción").fill("Verifique el apriete de las conexiones.");
    await step2.getByLabel("Requiere foto").check();
    await editor.getByRole("button", { name: "Guardar pasos" }).click();
    await expect(editor.getByRole("status")).toHaveText("Pasos guardados.");

    await page.getByRole("button", { name: "Publicar" }).click();
    await expect(page.getByText("Activa", { exact: true })).toBeVisible();

    await page.goto("/catalog/templates");
    const row = page
      .getByRole("region", { name: TYPE_NAME })
      .getByRole("row")
      .filter({ hasText: TEMPLATE_NAME });
    await expect(row.getByRole("cell").nth(1)).toHaveText("v2");
    await expect(row.getByRole("cell").nth(2)).toHaveText("—");
  });

  test("el técnico recibe la página 404 en /catalog/templates", async ({ page }) => {
    await login(page, USERS.tech1);

    const response = await page.goto("/catalog/templates");

    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  });
});
