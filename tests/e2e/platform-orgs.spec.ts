import { expect, test } from "@playwright/test";
import { login, ORG_A, supabaseAdmin, USERS } from "./helpers";

const SLUG = "empresa-e2e";
let originalLookahead = 30;

async function removeTestOrganization() {
  await supabaseAdmin().from("organizations").delete().eq("slug", SLUG);
}

test.describe("organizaciones y su configuración", () => {
  test.beforeAll(async () => {
    const { data } = await supabaseAdmin()
      .from("organizations")
      .select("preventive_lookahead_days")
      .eq("id", ORG_A)
      .single();
    originalLookahead = (data?.preventive_lookahead_days as number | undefined) ?? 30;
    await removeTestOrganization();
  });

  test.afterAll(async () => {
    // Ningún spec posterior hereda la política "Obligatoria" ni los días cambiados.
    await supabaseAdmin()
      .from("organizations")
      .update({ gps_policy: "optional", preventive_lookahead_days: originalLookahead })
      .eq("id", ORG_A);
    await removeTestOrganization();
  });

  test("el superadmin crea 'Empresa E2E' y la ve en la lista con sus 6 roles", async ({ page }) => {
    await login(page, USERS.platform);
    await page.goto("/platform/organizations");

    await page.getByLabel("Nombre", { exact: true }).fill("Empresa E2E");
    await page.getByLabel("Identificador (slug)").fill(SLUG);
    await page.getByLabel("Correo del administrador").fill("admin@empresa-e2e.mmi.test");
    await page.getByRole("button", { name: "Crear organización" }).click();

    await expect(page.getByRole("status")).toContainText("Organización creada.");
    await expect(page.getByRole("row", { name: /Empresa E2E\s+empresa-e2e/ })).toBeVisible();

    const admin = supabaseAdmin();
    const { data: org } = await admin.from("organizations").select("id").eq("slug", SLUG).single();
    const { data: roles } = await admin
      .from("roles")
      .select("system_key")
      .eq("organization_id", org?.id ?? "")
      .eq("is_system", true);
    expect((roles ?? []).map((role) => role.system_key).sort()).toEqual(
      ["admin", "client_manager", "client_responsible", "control", "leader", "technician"].sort(),
    );
  });

  test("el admin de A recibe la página 404 en /platform/organizations", async ({ page }) => {
    await login(page, USERS.admin);

    const response = await page.goto("/platform/organizations");

    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  });

  test("el líder solo ve los días de anticipación y su cambio persiste", async ({ page }) => {
    await login(page, USERS.leader);
    await page.goto("/settings/organization");

    const days = page.getByLabel("Días de anticipación de preventivos");
    await expect(days).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(0);
    await expect(page.getByLabel("IVA (%)")).toHaveCount(0);

    await days.fill("45");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByRole("status")).toHaveText("Cambios guardados.");

    await page.reload();
    await expect(page.getByLabel("Días de anticipación de preventivos")).toHaveValue("45");
  });

  test("el admin pone la política GPS en Obligatoria y persiste", async ({ page }) => {
    await login(page, USERS.admin);
    await page.goto("/settings/organization");

    await page.getByRole("radio", { name: "Obligatoria" }).check();
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByRole("status")).toHaveText("Cambios guardados.");

    await page.reload();
    await expect(page.getByRole("radio", { name: "Obligatoria" })).toBeChecked();
  });
});
