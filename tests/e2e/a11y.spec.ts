import { expect, type Page, test } from "@playwright/test";
import { type CreatedOrder, createPreventiveOrder, login, USERS } from "./helpers";

// Verificación de accesibilidad propia, sin librería, a 375 px en las cuatro pantallas de entrada de cada rol.

test.use({ viewport: { width: 375, height: 812 } });

let order: CreatedOrder; // preventiva de TR-001 asignada a técnico 1

test.beforeAll(async () => {
  order = await createPreventiveOrder();
});

/** Las propiedades que toda pantalla cumple. */
async function auditPage(page: Page) {
  await expect(page.locator("h1"), "exactamente un h1").toHaveCount(1);

  const controls = page.locator(
    "input:not([type=hidden]):visible, select:visible, textarea:visible",
  );
  for (const control of await controls.all()) {
    await expect(control, "todo control visible tiene nombre accesible").toHaveAccessibleName(/\S/);
  }

  await expect(page.locator("img:not([alt])"), "toda imagen tiene alt").toHaveCount(0);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "sin scroll horizontal").toBeLessThanOrEqual(0);

  // El primer Tab desde el inicio del documento lleva al enlace para saltar al contenido.
  await page.locator("body").focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Saltar al contenido" })).toBeFocused();
}

/** Todo botón y enlace visible dentro de `scope` mide al menos 44 px de alto. */
async function expectTouchTargets(page: Page, scope: ReturnType<Page["locator"]>) {
  const targets = scope.locator("a:visible, button:visible");
  expect(await targets.count()).toBeGreaterThan(0);
  for (const target of await targets.all()) {
    const box = await target.boundingBox();
    const name = (await target.textContent())?.trim() || (await target.getAttribute("aria-label"));
    expect(box?.height ?? 0, `objetivo táctil «${name}» ≥ 44 px`).toBeGreaterThanOrEqual(44);
  }
}

test.describe("accesibilidad básica a 375 px", () => {
  test("/login", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await auditPage(page);
  });

  test("/dashboard del admin, con la navegación inferior de 44 px", async ({ page }) => {
    await login(page, USERS.admin);
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await auditPage(page);
    await expectTouchTargets(page, page.getByRole("navigation", { name: "Navegación inferior" }));
  });

  test("/tech/orders/<id> del técnico, con objetivos de 44 px", async ({ page }) => {
    await login(page, USERS.tech1);
    await page.goto(`/tech/orders/${order.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(order.number);
    await auditPage(page);
    await expectTouchTargets(page, page.locator("main"));
    await expectTouchTargets(page, page.getByRole("navigation", { name: "Navegación inferior" }));
  });

  test("/portal del cliente", async ({ page }) => {
    await login(page, USERS.clientManager);
    await page.goto("/portal");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await auditPage(page);
  });
});
