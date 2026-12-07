import { expect, test } from "@playwright/test";
import {
  type CreatedOrder,
  createPreventiveOrder,
  EQUIPMENT,
  login,
  supabaseAdmin,
  USERS,
} from "./helpers";

// Una orden propia (TR-001, técnico 1 líder) creada con el helper; el spec la cancela por la interfaz.
let order: CreatedOrder;
let month = "";

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  order = await createPreventiveOrder();
  const { data, error } = await supabaseAdmin()
    .from("work_orders")
    .select("scheduled_at")
    .eq("id", order.id)
    .single();
  if (error || !data?.scheduled_at) throw new Error(`fecha de la orden: ${error?.message}`);
  // Mes de la fecha programada en Costa Rica (AAAA-MM).
  month = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" })
    .format(new Date(data.scheduled_at))
    .slice(0, 7);
});

test.describe("detalle y transiciones de la orden", () => {
  test("iniciar con seguridad crítica pendiente muestra el error y sigue Programada", async ({
    page,
  }) => {
    await login(page, USERS.leader);
    await page.goto(`/orders/${order.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(order.number);

    await page.getByRole("button", { name: "Iniciar" }).click();

    await expect(page.getByText("Complete los pasos críticos de seguridad.")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Programada", { exact: true })).toBeVisible();
  });

  test("cancelar exige motivo; con motivo queda Cancelada y en la línea de tiempo", async ({
    page,
  }) => {
    await login(page, USERS.leader);
    await page.goto(`/orders/${order.id}`);

    await page.getByRole("button", { name: "Cancelar orden" }).click();
    const dialog = page.getByRole("dialog", { name: "Cancelar orden" });
    await dialog.getByRole("button", { name: "Cancelar orden" }).click();
    await expect(dialog.getByText("Indique el motivo de la cancelación.")).toBeVisible();

    await dialog.getByLabel("Motivo de la cancelación").fill("El cliente pidió reprogramar.");
    await dialog.getByRole("button", { name: "Cancelar orden" }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByText("Cancelada", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Línea de tiempo" }).getByText("Programada → Cancelada"),
    ).toBeVisible();
  });

  test("el historial de TR-001 lista la orden", async ({ page }) => {
    await login(page, USERS.leader);
    await page.goto(`/equipment/${EQUIPMENT.TR001}/history`);

    await expect(page.getByRole("link", { name: order.number })).toBeVisible();
  });

  test("el calendario del mes de la orden muestra su número", async ({ page }) => {
    await login(page, USERS.leader);
    await page.goto(`/calendar?month=${month}`);

    await expect(page.getByRole("link", { name: new RegExp(order.number) })).toBeVisible();
  });
});
