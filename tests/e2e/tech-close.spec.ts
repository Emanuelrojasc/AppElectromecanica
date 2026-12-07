import { expect, type Page, test } from "@playwright/test";
import {
  type CreatedOrder,
  fillRequiredResults,
  login,
  startedOrder,
  supabaseAdmin,
  USERS,
} from "./helpers";

// Dos órdenes propias en progreso con el técnico 1 asignado: una con pendientes y otra completa.
let open: CreatedOrder;
let ready: CreatedOrder;

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  open = await startedOrder();
  ready = await startedOrder();
  await fillRequiredResults(ready.id);
});

async function openStep(page: Page, order: CreatedOrder, step: string) {
  await page.goto(`/tech/orders/${order.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(order.number);
  await page.getByRole("button", { name: step, exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: step })).toBeVisible();
}

test.describe("actividades, observaciones y cierre", () => {
  test("una medición fuera de rango se marca y se conserva al recargar", async ({ page }) => {
    await login(page, USERS.tech1);
    await openStep(page, open, "Checklist");
    const field = page.getByRole("listitem").filter({ hasText: "Resistencia de aislamiento" });
    const input = field.getByLabel("Resistencia de aislamiento");
    await input.fill("500");
    await expect(field.getByText("Fuera de rango: mínimo 1000 MΩ.")).toBeVisible();
    await input.blur();
    await expect(field.getByText("Guardado", { exact: true })).toBeVisible();

    await page.reload();
    await page.getByRole("button", { name: "Checklist", exact: true }).click();
    const reloaded = page.getByRole("listitem").filter({ hasText: "Resistencia de aislamiento" });
    await expect(reloaded.getByLabel("Resistencia de aislamiento")).toHaveValue("500");
    await expect(reloaded.getByText(/Fuera de rango/)).toBeVisible();

    const { data } = await supabaseAdmin()
      .from("work_order_results")
      .select("value_number, is_out_of_range")
      .eq("work_order_id", open.id)
      .eq("is_out_of_range", true);
    expect(data).toEqual([{ value_number: 500, is_out_of_range: true }]);
  });

  test("con obligatorios pendientes, «Finalizar trabajo» queda deshabilitado", async ({ page }) => {
    await login(page, USERS.tech1);
    await openStep(page, open, "Cierre");
    await expect(page.getByText("Faltan pasos obligatorios.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Finalizar trabajo" })).toBeDisabled();
  });

  test("una actividad agregada se conserva al recargar", async ({ page }) => {
    await login(page, USERS.tech1);
    await openStep(page, open, "Actividades");
    await page.getByLabel("Nueva actividad").fill("Limpieza de bornes");
    await page.getByRole("button", { name: "Agregar actividad" }).click();
    const list = page.getByRole("list", { name: "Actividades realizadas" });
    await expect(list.getByText("Limpieza de bornes", { exact: true })).toBeVisible();

    await page.getByLabel("Observaciones generales").fill("Bornes con sulfatación leve.");
    await page.getByRole("button", { name: "Guardar observaciones" }).click();
    await expect(page.getByText("Observaciones guardadas.")).toBeVisible();

    await page.reload();
    await page.getByRole("button", { name: "Actividades", exact: true }).click();
    await expect(
      page.getByRole("list", { name: "Actividades realizadas" }).getByText("Limpieza de bornes", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByLabel("Observaciones generales")).toHaveValue(
      "Bornes con sulfatación leve.",
    );
  });

  test("con todo completo, «Finalizar trabajo» deja la orden Finalizada", async ({ page }) => {
    await login(page, USERS.tech1);
    await openStep(page, ready, "Cierre");
    const finish = page.getByRole("button", { name: "Finalizar trabajo" });
    await expect(finish).toBeEnabled();
    await finish.click();

    await expect(page.getByText("Finalizada", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ir a recepción" })).toHaveAttribute(
      "href",
      `/tech/orders/${ready.id}/sign`,
    );

    const { data } = await supabaseAdmin()
      .from("work_orders")
      .select("status")
      .eq("id", ready.id)
      .single();
    expect(data?.status).toBe("completed");
  });
});
