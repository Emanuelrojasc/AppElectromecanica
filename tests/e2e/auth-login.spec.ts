import { expect, test } from "@playwright/test";
import { login, USERS } from "./helpers";

const INVALID = "Correo o contraseña incorrectos.";

test.describe("login y logout", () => {
  test("el admin sembrado entra y llega a /dashboard", async ({ page }) => {
    await login(page, USERS.admin);
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("una contraseña incorrecta muestra el error genérico y no sale de /login", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill(USERS.admin.email);
    await page.getByLabel("Contraseña").fill("Contrasena-Equivocada-1");
    await page.getByRole("button", { name: "Ingresar" }).click();

    await expect(page.getByRole("alert").filter({ hasText: INVALID })).toHaveText(INVALID);
    await expect(page).toHaveURL(/\/login(\?|$)/);
  });

  test("un correo inexistente recibe exactamente el mismo mensaje", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill(`nadie-${crypto.randomUUID()}@mmi.test`);
    await page.getByLabel("Contraseña").fill("Contrasena-Equivocada-1");
    await page.getByRole("button", { name: "Ingresar" }).click();

    await expect(page.getByRole("alert").filter({ hasText: INVALID })).toHaveText(INVALID);
    await expect(page).toHaveURL(/\/login(\?|$)/);
  });

  test("un correo mal escrito muestra un error de campo y no sale de /login", async ({ page }) => {
    await page.goto("/login");
    const email = page.getByLabel("Correo electrónico");
    await email.fill("esto-no-es-un-correo");
    await page.getByLabel("Contraseña").fill("Mmi-Demo-2026!");
    await page.getByRole("button", { name: "Ingresar" }).click();

    await expect(email).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#email-error")).toBeVisible();
    await expect(page).toHaveURL(/\/login(\?|$)/);
  });

  test("POST /auth/signout responde 303 a /login y borra las cookies sb-", async ({
    page,
    context,
  }) => {
    await login(page, USERS.admin);
    const before = await context.cookies();
    expect(before.some((cookie) => cookie.name.startsWith("sb-"))).toBe(true);

    const signout = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/auth/signout",
    );
    await page.evaluate(() => {
      const form = document.createElement("form");
      form.method = "post";
      form.action = "/auth/signout";
      document.body.append(form);
      form.submit();
    });
    const response = await signout;

    expect(response.status()).toBe(303);
    expect(new URL(response.headers().location ?? "", page.url()).pathname).toBe("/login");
    await expect(page).toHaveURL(/\/login$/);

    const after = await context.cookies();
    expect(after.filter((cookie) => cookie.name.startsWith("sb-"))).toEqual([]);
  });
});
