import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { login, ORG_A, supabaseAdmin, USERS } from "./helpers";

// El procedimiento de ejemplo sembrado solo se lee: aprobar una versión retira la vigente y cambiaría
// los pasos que copian las órdenes de otros specs. Crear versión y aprobar se prueban sobre un
// procedimiento propio de un tipo de equipo propio, sin equipos.
const suffix = randomUUID();
const TYPE_NAME = `E2E-${suffix}`;
// equipment_types.code exige ^[a-z_]+$: el uuid se pasa a letras (dígito d → letra a+d).
const TYPE_CODE = `e_s_${suffix.replace(/-/g, "").replace(/\d/g, (d) => "abcdefghij"[Number(d)] ?? "a")}`;
const PROCEDURE_NAME = `Procedimiento E2E ${suffix.slice(0, 8)}`;
const SEEDED_NAME = "EJEMPLO – NO APROBADO · Transformador";

let procedureId = "";
let approvedId = "";

function unwrap<R>(result: { data: unknown; error: { message: string } | null }, what: string): R {
  if (result.error || result.data === null || result.data === undefined)
    throw new Error(`${what}: ${result.error?.message ?? "sin datos"}`);
  return result.data as R;
}

test.describe.configure({ mode: "serial" });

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
  const procedure = unwrap<{ id: string }>(
    await admin
      .from("safety_procedure_templates")
      .insert({ organization_id: ORG_A, equipment_type_id: type.id, name: PROCEDURE_NAME })
      .select("id")
      .single(),
    "procedimiento E2E",
  );
  const version = unwrap<{ id: string }>(
    await admin
      .from("safety_procedure_versions")
      .insert({
        organization_id: ORG_A,
        template_id: procedure.id,
        version: 1,
        declared_risks: ["electrical_energy"],
      })
      .select("id")
      .single(),
    "versión 1",
  );
  unwrap(
    await admin
      .from("safety_procedure_steps")
      .insert({
        organization_id: ORG_A,
        version_id: version.id,
        position: 1,
        kind: "loto",
        instruction: "Paso inicial E2E: bloquee y etiquete la fuente.",
      })
      .select("id"),
    "paso inicial",
  );
  // Sin usuario (service role) solo rigen los checks: se aprueba directo con quien aprueba y la fecha.
  unwrap(
    await admin
      .from("safety_procedure_versions")
      .update({
        status: "approved",
        approved_by: USERS.admin.id,
        approved_at: new Date().toISOString(),
      })
      .eq("id", version.id)
      .select("id"),
    "aprobar versión 1",
  );
  procedureId = procedure.id;
  approvedId = version.id;
});

test.describe("procedimientos de seguridad", () => {
  test("el procedimiento de ejemplo sembrado muestra el aviso EJEMPLO – NO APROBADO", async ({
    page,
  }) => {
    await login(page, USERS.leader);
    await page.goto("/catalog/safety");
    await page.getByRole("link", { name: SEEDED_NAME }).click();

    await expect(page.getByRole("heading", { level: 1 })).toContainText(SEEDED_NAME);
    await expect(page.getByRole("note")).toContainText("EJEMPLO – NO APROBADO");
  });

  test("el líder crea una versión y en el borrador no ve el botón Aprobar versión", async ({
    page,
  }) => {
    await login(page, USERS.leader);
    await page.goto(`/catalog/safety/${approvedId}`);
    await page.getByRole("button", { name: "Crear versión" }).click();

    await expect(page.getByText("Versión 2")).toBeVisible();
    await expect(page.getByText("Borrador", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("listitem", { name: "Paso 1" }).getByText("Paso inicial E2E"),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Aprobar versión" })).toHaveCount(0);
  });

  test("el admin aprueba el borrador y ve Aprobada con su nombre", async ({ page }) => {
    const draft = unwrap<{ id: string }>(
      await supabaseAdmin()
        .from("safety_procedure_versions")
        .select("id")
        .eq("template_id", procedureId)
        .eq("status", "draft")
        .single(),
      "borrador",
    );

    await login(page, USERS.admin);
    await page.goto(`/catalog/safety/${draft.id}`);
    await page.getByRole("button", { name: "Aprobar versión" }).click();

    await expect(page.getByText("Aprobada", { exact: true })).toBeVisible();
    await expect(page.getByText("Aprobada por Admin Demo")).toBeVisible();
    await expect(page.getByRole("button", { name: "Aprobar versión" })).toHaveCount(0);
  });

  test("el técnico recibe la página 404 en /catalog/safety", async ({ page }) => {
    await login(page, USERS.tech1);

    const response = await page.goto("/catalog/safety");

    expect(response?.status()).toBe(404);
  });
});
