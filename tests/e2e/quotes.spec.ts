import { expect, type Locator, type Page, test } from "@playwright/test";
import { computeQuoteTotals, formatMoney } from "../../src/lib/money/tax";
import { CLIENT_1, createCorrectiveOrder, login, ORG_A, supabaseAdmin, USERS } from "./helpers";

// El navegador y Node pueden usar espacios distintos (normal, duro o estrecho) al formatear montos.
const compact = (text: string) => text.replace(/\s/g, "");

async function expectAmount(locator: Locator, amount: number) {
  await expect
    .poll(async () => compact((await locator.textContent()) ?? ""))
    .toBe(compact(formatMoney(amount, "CRC", "es")));
}

async function fillItem(
  page: Page,
  n: number,
  item: { description: string; quantity: string; unitPrice: string; exempt: boolean },
) {
  const row = page.getByRole("group", { name: `Ítem ${n}` });
  await row.getByLabel("Descripción").fill(item.description);
  await row.getByLabel("Cantidad").fill(item.quantity);
  await row.getByLabel("Precio unitario").fill(item.unitPrice);
  if (item.exempt) await row.getByLabel("Exento de IVA").check();
}

/** Usuarios del cliente 1 con quotes.approve en la organización A, calculados con el cliente admin. */
async function approversOfClient1(): Promise<string[]> {
  const admin = supabaseAdmin();
  const { data: grants } = await admin
    .from("role_permissions")
    .select("role_id")
    .eq("organization_id", ORG_A)
    .eq("permission_code", "quotes.approve")
    .eq("is_active", true);
  const roleIds = (grants ?? []).map((g: { role_id: string }) => g.role_id);
  const { data: holders } = await admin
    .from("user_roles")
    .select("user_id")
    .eq("organization_id", ORG_A)
    .in("role_id", roleIds)
    .eq("is_active", true);
  const holderIds = (holders ?? []).map((h: { user_id: string }) => h.user_id);
  const { data: profiles } = await admin
    .from("profiles")
    .select("id")
    .eq("user_type", "client")
    .eq("client_id", CLIENT_1)
    .in("id", holderIds);
  return (profiles ?? []).map((p: { id: string }) => p.id).sort();
}

test.describe("cotizaciones", () => {
  test("ítems con totales de computeQuoteTotals y «Enviar al cliente» con avisos quote_pending", async ({
    page,
  }) => {
    const order = await createCorrectiveOrder();
    await login(page, USERS.leader);
    await page.goto(`/quotes/new?order=${order.id}`);
    await expect(page.getByText(order.number, { exact: true })).toBeVisible();
    await page.getByLabel("Descripción").fill("Cambio de bushing de alta tensión");
    await page.getByRole("button", { name: "Crear cotización" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^COT-\d{4}-\d{6}$/);
    const quoteId = page.url().split("/").pop() ?? "";

    await page.getByRole("button", { name: "Agregar ítem" }).click();
    await fillItem(page, 1, {
      description: "Mano de obra",
      quantity: "2",
      unitPrice: "1000",
      exempt: false,
    });
    await page.getByRole("button", { name: "Agregar ítem" }).click();
    await fillItem(page, 2, {
      description: "Trámite exento",
      quantity: "1",
      unitPrice: "500",
      exempt: true,
    });

    const expected = computeQuoteTotals(
      [
        { quantity: 2, unitPrice: 1000, isTaxExempt: false },
        { quantity: 1, unitPrice: 500, isTaxExempt: true },
      ],
      13,
    );
    await expectAmount(page.getByLabel("Subtotal"), expected.subtotal);
    await expectAmount(page.getByLabel(/^IVA/), expected.tax);
    await expectAmount(page.getByLabel("Total", { exact: true }), expected.total);

    await page.getByRole("button", { name: "Guardar ítems" }).click();
    await expect(page.getByText("Ítems guardados.")).toBeVisible();
    await page.reload();
    await expectAmount(page.getByLabel("Total", { exact: true }), expected.total);

    await page.getByRole("button", { name: "Enviar al cliente" }).click();
    await expect(page.getByText("Enviada", { exact: true })).toBeVisible();
    // Enviada, los montos salen de la base y siguen siendo los de computeQuoteTotals.
    await expectAmount(page.getByLabel("Total", { exact: true }), expected.total);

    // La lista muestra la cotización con su estado.
    const number = (await page.getByRole("heading", { level: 1 }).textContent()) ?? "";
    await page.goto("/quotes");
    const row = page.getByRole("row").filter({ hasText: number });
    await expect(row.getByText("Enviada", { exact: true })).toBeVisible();

    const approvers = await approversOfClient1();
    expect(approvers).toContain(USERS.clientManager.id);
    const { data: notices } = await supabaseAdmin()
      .from("notifications")
      .select("user_id, channel")
      .eq("type", "quote_pending")
      .eq("reference_id", quoteId);
    const inApp = (notices ?? [])
      .filter((n: { channel: string }) => n.channel === "in_app")
      .map((n: { user_id: string }) => n.user_id)
      .sort();
    const email = (notices ?? [])
      .filter((n: { channel: string }) => n.channel === "email")
      .map((n: { user_id: string }) => n.user_id)
      .sort();
    expect(inApp).toEqual(approvers);
    expect(email).toEqual(approvers);
  });

  test("la autorización directa energizada exige autorizador y, completa, deja la orden Aprobada", async ({
    page,
  }) => {
    const order = await createCorrectiveOrder();
    await login(page, USERS.leader);
    await page.goto(`/quotes/new?order=${order.id}`);
    const form = page.getByRole("form", { name: "Registrar autorización directa" });
    await form.getByLabel("Quién autoriza").fill("Ana Rojas");
    await form.getByLabel("Texto aceptado").fill("Autorizo el cambio del bushing sin cotización.");
    await form.getByLabel("Trabajo energizado").check();
    await form.getByRole("button", { name: "Registrar autorización" }).click();
    await expect(form.getByText("Indique el autorizador calificado.")).toBeVisible();

    await form.getByLabel("Autorizador calificado").fill("Ing. Carlos Mora");
    await form.getByRole("button", { name: "Registrar autorización" }).click();
    await expect(page).toHaveURL(new RegExp(`/orders/${order.id}$`));
    await expect(page.getByText("Aprobada", { exact: true })).toBeVisible();

    const { data } = await supabaseAdmin()
      .from("work_orders")
      .select("status, authorization_id")
      .eq("id", order.id)
      .single();
    expect(data?.status).toBe("approved");
    expect(data?.authorization_id).not.toBeNull();
  });
});
