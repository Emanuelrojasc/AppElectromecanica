import { type Browser, expect, type Page, test } from "@playwright/test";
import { crDate, createPreventiveOrder, login, type SeedUser, USERS } from "./helpers";

const HEADER =
  "numero_orden,categoria,fecha,proveedor,monto,moneda,estado,reembolsable,facturable,tecnico";

/** Página con la sesión de un usuario sembrado, en su propio contexto (cookies separadas). */
async function pageAs(browser: Browser, user: SeedUser): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, user);
  return page;
}

/** El gasto de la orden en "Mis viáticos" del técnico. */
function myExpense(page: Page, orderNumber: string) {
  return page.getByRole("listitem").filter({ hasText: orderNumber });
}

/** El gasto de la orden en la revisión del líder. */
function reviewItem(page: Page, orderNumber: string) {
  return page.getByRole("list", { name: "Revisión de viáticos." }).getByRole("listitem").filter({
    hasText: orderNumber,
  });
}

test.describe("viáticos: registro, revisión, corrección y exportación", () => {
  test("rechazo con motivo, corrección, aprobación, CSV, 403 del técnico y leyenda de /billing", async ({
    browser,
  }) => {
    const order = await createPreventiveOrder({ lead: USERS.leader, crew: [USERS.tech1] });
    const tech = await pageAs(browser, USERS.tech1);
    const leader = await pageAs(browser, USERS.leader);

    // El técnico 1 registra un gasto "Peajes" de 1500 en la orden.
    await tech.goto("/tech/expenses");
    await expect(tech.getByRole("heading", { level: 1 })).toHaveText("Mis viáticos.");
    await tech.getByLabel("Orden").selectOption({ label: order.number });
    await tech.getByLabel("Categoría").selectOption({ label: "Peajes" });
    await tech.getByLabel("Monto").fill("1500");
    await tech.getByRole("button", { name: "Enviar gasto" }).click();
    await expect(tech.getByRole("status")).toHaveText("Gasto enviado a revisión.");
    await tech.reload();
    await expect(myExpense(tech, order.number)).toContainText("Enviado");

    // El líder A lo rechaza sin motivo: ve el error; con motivo, el rechazo queda registrado.
    await leader.goto("/expenses/review");
    const pending = reviewItem(leader, order.number);
    await pending.getByRole("button", { name: "Rechazar" }).click();
    await expect(reviewItem(leader, order.number).getByRole("alert")).toHaveText(
      "Indique el motivo del rechazo.",
    );
    await reviewItem(leader, order.number)
      .getByLabel("Motivo del rechazo")
      .fill("Falta el comprobante del peaje");
    await reviewItem(leader, order.number).getByRole("button", { name: "Rechazar" }).click();
    await expect(leader.getByRole("status")).toHaveText("Gasto rechazado. Se avisó al técnico.");
    await expect(reviewItem(leader, order.number)).toHaveCount(0);

    // El técnico 1 ve "Rechazado" y el motivo, y lo corrige.
    await tech.goto("/tech/expenses");
    const rejected = myExpense(tech, order.number);
    await expect(rejected).toContainText("Rechazado");
    await expect(rejected).toContainText("Falta el comprobante del peaje");
    await rejected.getByRole("link", { name: "Corregir" }).click();
    await expect(tech.getByRole("form", { name: "Corregir gasto rechazado" })).toBeVisible();
    await tech.getByLabel("Monto").fill("1600");
    await tech.getByRole("button", { name: "Enviar corrección" }).click();
    await expect(tech).toHaveURL(/\/tech\/expenses$/);
    await expect(myExpense(tech, order.number)).toContainText("Corregido");

    // El líder A aprueba la corrección y el técnico 1 ve "Aprobado".
    await leader.goto("/expenses/review");
    await expect(reviewItem(leader, order.number)).toContainText("Corregido");
    await reviewItem(leader, order.number).getByRole("button", { name: "Aprobar" }).click();
    await expect(leader.getByRole("status")).toHaveText("Gasto aprobado.");
    await tech.goto("/tech/expenses");
    await expect(myExpense(tech, order.number)).toContainText("Aprobado");

    // El admin A descarga el CSV de hoy: la primera línea (sin BOM) es el encabezado exacto.
    const admin = await pageAs(browser, USERS.admin);
    const url = `/api/v1/exports/expenses?format=csv&from=${crDate()}&to=${crDate()}`;
    const csv = await admin.request.get(url);
    expect(csv.status()).toBe(200);
    expect(csv.headers()["content-disposition"]).toBe(
      `attachment; filename="viaticos-${crDate()}-${crDate()}.csv"`,
    );
    const body = await csv.text();
    expect(body.split(/\r?\n/)[0]?.replace(/^﻿/, "")).toBe(HEADER);
    expect(body).toContain(order.number);

    // El técnico 1 no tiene expenses.export: 403.
    expect((await tech.request.get(url)).status()).toBe(403);

    // El admin A abre /billing y ve la leyenda de registro no fiscal.
    await admin.goto("/billing");
    await expect(
      admin.getByText("Registro no fiscal: la factura electrónica se emite fuera de MMI."),
    ).toBeVisible();
  });
});
