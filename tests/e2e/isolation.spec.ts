import { expect, type Page, test } from "@playwright/test";
import {
  CLIENT_1,
  type CreatedOrder,
  type CreatedQuote,
  createPreventiveOrder,
  EQUIPMENT,
  login,
  sentQuote,
  supabaseAs,
  USERS,
} from "./helpers";

// Aislamiento visto desde la interfaz y la API: un registro de otra organización, de otro cliente o de una orden no
// asignada se responde con la página 404, nunca con un 403 que confirme que existe.

let order: CreatedOrder; // preventiva de TR-001 (org A), asignada solo a técnico 1
let quote: CreatedQuote; // cotización enviada al cliente 1

test.beforeAll(async () => {
  order = await createPreventiveOrder();
  quote = await sentQuote();
});

async function expectNotFound(page: Page, path: string) {
  const response = await page.goto(path);
  expect(response?.status(), path).toBe(404);
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
}

test.describe("aislamiento entre organizaciones, clientes y técnicos", () => {
  test("admin B recibe 404 en el cliente, el equipo y la orden de org A", async ({ page }) => {
    await login(page, USERS.adminB);
    await expectNotFound(page, `/clients/${CLIENT_1}`);
    await expectNotFound(page, `/equipment/${EQUIPMENT.TR001}`);
    await expectNotFound(page, `/orders/${order.id}`);
  });

  test("con la API, admin B ve 0 filas del cliente 1, de TR-001 y de la orden de org A", async () => {
    const adminB = await supabaseAs(USERS.adminB);
    const clients = await adminB.from("clients").select("id").eq("id", CLIENT_1);
    expect(clients.error).toBeNull();
    expect(clients.data).toEqual([]);
    const equipment = await adminB.from("equipment").select("id").eq("id", EQUIPMENT.TR001);
    expect(equipment.error).toBeNull();
    expect(equipment.data).toEqual([]);
    const orders = await adminB.from("work_orders").select("id").eq("id", order.id);
    expect(orders.error).toBeNull();
    expect(orders.data).toEqual([]);
  });

  test("cliente2.jefe recibe 404 en una cotización del cliente 1 y la API no la devuelve", async ({
    page,
  }) => {
    await login(page, USERS.client2Manager);
    await expectNotFound(page, `/portal/quotes/${quote.id}`);

    const client2 = await supabaseAs(USERS.client2Manager);
    const quotes = await client2.from("quotes").select("id").eq("id", quote.id);
    expect(quotes.error).toBeNull();
    expect(quotes.data).toEqual([]);
  });

  test("técnico 2 recibe 404 en una orden asignada solo a técnico 1", async ({ page }) => {
    await login(page, USERS.tech2);
    await expectNotFound(page, `/tech/orders/${order.id}`);

    const tech2 = await supabaseAs(USERS.tech2);
    const orders = await tech2.from("work_orders").select("id").eq("id", order.id);
    expect(orders.error).toBeNull();
    expect(orders.data).toEqual([]);
  });
});
