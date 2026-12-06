import { expect, type Page, test } from "@playwright/test";
import { login, USERS } from "./helpers";

// Abre /dashboard; si el guard (E2-T5) redirige a /login, inicia sesión como admin y vuelve.
async function openDashboard(page: Page) {
  await page.goto("/dashboard");
  if (new URL(page.url()).pathname.endsWith("/login")) {
    await login(page, USERS.admin);
    await page.goto("/dashboard");
  }
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

async function horizontalOverflow(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

test.describe("shell a 1440 px", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("muestra 'Principal' y oculta 'Navegación inferior'", async ({ page }) => {
    await openDashboard(page);
    await expect(page.getByRole("navigation", { name: "Principal" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Navegación inferior" })).toBeHidden();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });
});

test.describe("shell a 375 px", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("muestra 'Navegación inferior' con enlaces de 44 px y oculta 'Principal'", async ({
    page,
  }) => {
    await openDashboard(page);
    const bottom = page.getByRole("navigation", { name: "Navegación inferior" });
    await expect(bottom).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Principal" })).toBeHidden();

    const links = bottom.getByRole("link");
    await expect(links).toHaveCount(4);
    for (const link of await links.all()) {
      const box = await link.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    }
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });
});
