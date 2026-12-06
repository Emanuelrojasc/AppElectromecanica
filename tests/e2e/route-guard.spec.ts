import { expect, test } from "@playwright/test";
import { DEMO_PASSWORD, login, USERS } from "./helpers";

test.describe("guard de rutas", () => {
  test("un anónimo en /dashboard recibe 307 a /login?next=%2Fdashboard", async ({ request }) => {
    const response = await request.get("/dashboard", { maxRedirects: 0 });

    expect(response.status()).toBe(307);
    expect(response.headers().location ?? "").toContain("/login?next=%2Fdashboard");
  });

  test("/api/health responde 200 sin sesión", async ({ request }) => {
    const response = await request.get("/api/health", { maxRedirects: 0 });

    expect(response.status()).toBe(200);
  });

  test("el técnico sembrado abre /dashboard con 200 y ve la navegación", async ({ page }) => {
    await login(page, USERS.tech1);

    const response = await page.goto("/dashboard");

    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("navigation", { name: /^(Principal|Navegación inferior)$/ }).first(),
    ).toBeVisible();
    await expect(page.getByText("Técnico Uno")).toBeVisible();
  });

  test("tras iniciar sesión vuelve a la ruta pedida en next", async ({ page }) => {
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/login\?next=%2Fsettings$/);

    await page.getByLabel("Correo electrónico").fill(USERS.admin.email);
    await page.getByLabel("Contraseña").fill(DEMO_PASSWORD);
    await page.getByRole("button", { name: "Ingresar" }).click();

    await expect(page).toHaveURL(/\/settings$/);
  });
});
