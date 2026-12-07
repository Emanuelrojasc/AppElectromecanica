import { expect, test } from "@playwright/test";
import {
  CLIENT_1,
  CLIENT_B,
  crDate,
  login,
  ORG_A,
  SITE_1,
  SITE_B,
  supabaseAdmin,
  supabaseAs,
  USERS,
} from "./helpers";

// Las órdenes que crea este spec se cancelan al final: ningún otro spec debe encontrar una preventiva
// abierta en TR-001 / TR-002 por culpa de este.
const created: string[] = [];

async function countOrders(orgId: string): Promise<number> {
  const { count, error } = await supabaseAdmin()
    .from("work_orders")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", orgId);
  if (error) throw new Error(`contar órdenes: ${error.message}`);
  return count ?? 0;
}

test.afterAll(async () => {
  if (created.length === 0) return;
  const leader = await supabaseAs(USERS.leader);
  for (const id of created) {
    const { error } = await leader
      .from("work_orders")
      .update({ status: "cancelled", cancel_reason: "Limpieza del spec orders-create" })
      .eq("id", id);
    if (error) throw new Error(`cancelar ${id}: ${error.message}`);
  }
});

test.describe("creación de órdenes", () => {
  test("el líder crea una preventiva para dos equipos con un líder y ve el número OT", async ({
    page,
  }) => {
    await login(page, USERS.leader);
    await page.goto(`/orders/new?client=${CLIENT_1}&site=${SITE_1}`);

    await page.getByLabel(/^TR-001/).check();
    await page.getByLabel(/^TR-002/).check();
    await page.getByLabel("Fecha y hora programadas").fill(`${crDate(3)}T09:00`);
    await page.getByLabel("En la cuadrilla: Técnico Uno").check();
    await page.getByLabel("En la cuadrilla: Técnico Dos").check();
    await page.getByLabel("Líder: Técnico Uno").check();
    await page.getByRole("button", { name: "Crear orden" }).click();

    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
    created.push(page.url().split("/").pop() ?? "");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^OT-\d{4}-\d{6}$/);
    const crew = page.getByRole("region", { name: "Cuadrilla" });
    await expect(crew.getByRole("listitem").filter({ hasText: "Técnico Uno" })).toContainText(
      "Líder",
    );
    await expect(
      page.getByRole("region", { name: "Equipos y checklist" }).getByRole("article"),
    ).toHaveCount(2);
  });

  test("sin equipos seleccionados muestra el error y no crea la orden", async ({ page }) => {
    const before = await countOrders(ORG_A);
    await login(page, USERS.leader);
    await page.goto(`/orders/new?client=${CLIENT_1}&site=${SITE_1}`);

    await page.getByLabel("Fecha y hora programadas").fill(`${crDate(3)}T09:00`);
    await page.getByRole("button", { name: "Crear orden" }).click();

    await expect(page.getByText("Seleccione al menos un equipo.")).toBeVisible();
    await expect(page).toHaveURL(/\/orders\/new\?/);
    expect(await countOrders(ORG_A)).toBe(before);
  });

  test("el admin de B sin procedimiento usable ve el mensaje de seguridad", async ({ page }) => {
    await login(page, USERS.adminB);
    await page.goto(`/orders/new?client=${CLIENT_B}&site=${SITE_B}`);

    await page.getByLabel(/^TR-B-001/).check();
    await page.getByLabel("Fecha y hora programadas").fill(`${crDate(3)}T09:00`);
    await page.getByRole("button", { name: "Crear orden" }).click();

    await expect(
      page.getByText(
        "No hay un procedimiento de seguridad aprobado y utilizable para este tipo de equipo.",
      ),
    ).toBeVisible();
  });

  test("el técnico recibe la página 404 en /orders", async ({ page }) => {
    await login(page, USERS.tech1);

    const response = await page.goto("/orders");

    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  });
});
