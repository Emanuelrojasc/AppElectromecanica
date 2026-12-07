import { expect, type Page, test } from "@playwright/test";
import { type CreatedOrder, login, ORG_A, startedOrder, supabaseAdmin, USERS } from "./helpers";

// Repuesto propio con costo 1200 y precio 2500: el técnico ve nombre y cantidad, nunca esos montos.
let partId: string;

test.beforeAll(async () => {
  const admin = supabaseAdmin();
  const { data: part, error } = await admin
    .from("parts")
    .upsert(
      {
        organization_id: ORG_A,
        code: "FUS-10A",
        name: "Fusible 10A",
        unit: "unidad",
        sale_price: 2500,
        currency: "CRC",
        is_active: true,
      },
      { onConflict: "organization_id,code" },
    )
    .select("id")
    .single();
  if (error || !part) throw new Error(`No se pudo crear el repuesto: ${error?.message}`);
  partId = part.id;
  const { error: costError } = await admin
    .from("part_costs")
    .upsert(
      { organization_id: ORG_A, part_id: partId, unit_cost: 1200 },
      { onConflict: "part_id" },
    );
  if (costError) throw new Error(`No se pudo fijar el costo: ${costError.message}`);
});

async function openParts(page: Page, order: CreatedOrder) {
  await page.goto(`/tech/orders/${order.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(order.number);
  await page.getByRole("button", { name: "Repuestos", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Repuestos" })).toBeVisible();
}

async function addFuse(page: Page, quantity: string) {
  await page.getByLabel("Buscar repuesto").fill("FUS-10A");
  await page
    .getByRole("list", { name: "Repuestos del catálogo" })
    .getByRole("button", { name: /FUS-10A/ })
    .click();
  await page.getByLabel("Cantidad").fill(quantity);
  await page.getByRole("button", { name: "Agregar repuesto" }).click();
}

const usedList = (page: Page) => page.getByRole("list", { name: "Repuestos usados" });

test.describe("repuestos usados en el wizard", () => {
  test("2 unidades de «Fusible 10A» se conservan al recargar, sin costo ni precio", async ({
    page,
  }) => {
    const order = await startedOrder();
    await login(page, USERS.tech1);
    await openParts(page, order);
    await addFuse(page, "2");
    await expect(usedList(page).getByText("Fusible 10A × 2", { exact: true })).toBeVisible();

    await page.reload();
    await page.getByRole("button", { name: "Repuestos", exact: true }).click();
    await expect(usedList(page).getByText("Fusible 10A × 2", { exact: true })).toBeVisible();

    // Ni el costo 1200 ni el precio 2500 aparecen en la página, en ningún formato.
    await expect(page.locator("main")).not.toContainText(/1[\s.,\u00a0]?200|2[\s.,\u00a0]?500/, {
      useInnerText: true,
    });

    // El snapshot sí guardó el precio y el costo vigentes.
    const { data } = await supabaseAdmin()
      .from("work_order_parts")
      .select("quantity, unit_price_at_time, work_order_part_costs(unit_cost_at_time)")
      .eq("work_order_id", order.id)
      .eq("part_id", partId);
    expect(data).toEqual([
      {
        quantity: 2,
        unit_price_at_time: 2500,
        work_order_part_costs: [{ unit_cost_at_time: 1200 }],
      },
    ]);
  });

  test("un repuesto quitado desaparece de la lista al recargar", async ({ page }) => {
    const order = await startedOrder();
    await login(page, USERS.tech1);
    await openParts(page, order);
    await addFuse(page, "1");
    await expect(usedList(page).getByText("Fusible 10A × 1", { exact: true })).toBeVisible();

    await usedList(page).getByRole("button", { name: "Quitar: Fusible 10A" }).click();
    await expect(page.getByText("Todavía no hay repuestos registrados.")).toBeVisible();

    await page.reload();
    await page.getByRole("button", { name: "Repuestos", exact: true }).click();
    await expect(page.getByText("Todavía no hay repuestos registrados.")).toBeVisible();
    await expect(usedList(page)).toHaveCount(0);
  });

  test("una cantidad inválida muestra el error y no registra nada", async ({ page }) => {
    const order = await startedOrder();
    await login(page, USERS.tech1);
    await openParts(page, order);
    await addFuse(page, "0");
    await expect(
      page.getByText("Escriba una cantidad mayor que 0, con hasta 2 decimales."),
    ).toBeVisible();

    const { data } = await supabaseAdmin()
      .from("work_order_parts")
      .select("id")
      .eq("work_order_id", order.id);
    expect(data).toEqual([]);
  });
});
