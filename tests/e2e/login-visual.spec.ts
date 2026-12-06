import { expect, test } from "@playwright/test";

for (const width of [375, 1440]) {
  test.describe(`/login a ${width} px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("un h1, logo con alt y sin scroll horizontal", async ({ page }) => {
      await page.goto("/login");

      const headings = page.locator("h1");
      await expect(headings).toHaveCount(1);
      await expect(headings).toHaveText("Ingresar.");

      await expect(page.getByRole("img", { name: "My Maintenance Intelligence" })).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });

    test("formulario con etiquetas y botón de 44 px o más", async ({ page }) => {
      await page.goto("/login");

      await expect(page.getByLabel("Correo electrónico")).toBeVisible();
      await expect(page.getByLabel("Contraseña")).toBeVisible();

      const submit = page.getByRole("button", { name: "Ingresar" });
      await expect(submit).toBeVisible();
      const box = await submit.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    });
  });
}
