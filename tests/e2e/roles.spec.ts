import { expect, test } from "@playwright/test";
import { login, ORG_A, supabaseAdmin, USERS } from "./helpers";

const ROLE_NAME = "Supervisor e2e";

async function removeTestRole() {
  await supabaseAdmin().from("roles").delete().eq("organization_id", ORG_A).eq("name", ROLE_NAME);
}

test.describe("roles y permisos", () => {
  test.beforeAll(removeTestRole);
  test.afterAll(removeTestRole);

  test("el admin crea 'Supervisor e2e' con clients.view y sigue marcado al recargar", async ({
    page,
  }) => {
    await login(page, USERS.admin);
    await page.goto("/settings/roles");

    await page.getByLabel("Nombre del rol").fill(ROLE_NAME);
    await page.getByRole("radio", { name: "Interno" }).check();
    await page.getByRole("button", { name: "Crear rol" }).click();

    const role = page.getByRole("region", { name: ROLE_NAME });
    await expect(role).toBeVisible();
    await role.getByRole("checkbox", { name: /clients\.view/ }).check();
    await role.getByRole("button", { name: "Guardar permisos" }).click();
    await expect(role.getByRole("status").filter({ hasText: "Rol guardado." })).toBeVisible();

    await page.reload();
    const reloaded = page.getByRole("region", { name: ROLE_NAME });
    await expect(reloaded.getByRole("checkbox", { name: /clients\.view/ })).toBeChecked();
    await expect(reloaded.getByRole("checkbox", { name: /clients\.edit/ })).not.toBeChecked();
  });

  test("el formulario de un rol de cliente no ofrece permisos internos", async ({ page }) => {
    await login(page, USERS.admin);
    await page.goto("/settings/roles");

    const clientRole = page.getByRole("region", { name: "Jefe del cliente" });
    await expect(clientRole.getByRole("checkbox", { name: /portal\.view/ })).toBeVisible();
    await expect(clientRole.getByRole("checkbox", { name: /costs\.view/ })).toHaveCount(0);
    await expect(clientRole.getByText("costs.view")).toHaveCount(0);
  });

  test("el técnico recibe la página 404 en /settings/roles", async ({ page }) => {
    await login(page, USERS.tech1);

    const response = await page.goto("/settings/roles");

    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  });
});
