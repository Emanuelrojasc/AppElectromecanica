import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { crDate, EQUIPMENT, login, supabaseAdmin, USERS } from "./helpers";

// Flujo correctivo completo por la interfaz, desde el reporte del cliente:
// cliente.jefe reporta la falla de TR-002 → líder A crea la correctiva desde «Reportes de falla abiertos» con técnico 2
// como líder, solicita aprobación, crea y envía la cotización → cliente.jefe la aprueba → control A programa →
// técnico 2 ejecuta y solicita recepción → cliente.resp recibe.

const SAN_JOSE = { latitude: 9.9281, longitude: -84.0907, accuracy: 20 };
const description = `Falla E2E integral ${randomUUID().slice(0, 8)}: zumbido fuerte en TR-002`;

test.describe.configure({ mode: "serial" });
test.use({ geolocation: SAN_JOSE, permissions: ["geolocation"] });

let orderId = "";
let orderNumber = "";
let quoteId = "";

async function answerSafety(page: Page, text: string, button: string) {
  const item = page.getByRole("listitem").filter({ hasText: text });
  await item.getByRole("button", { name: button, exact: true }).click();
  await expect(item.getByText(/^Respondido:/)).toBeVisible();
}

async function openStep(page: Page, step: string) {
  await page.getByRole("button", { name: step, exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: step })).toBeVisible();
}

async function fillMeasure(page: Page, name: string, value: string) {
  const field = page.getByRole("listitem").filter({ hasText: name });
  await field.getByLabel(name).fill(value);
  await field.getByLabel(name).blur();
  await expect(field.getByText("Guardado", { exact: true })).toBeVisible();
}

async function sign(page: Page) {
  const canvas = page.getByRole("img", { name: "Área de firma" });
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (!box) throw new Error("sin área de firma");
  await page.mouse.move(box.x + 30, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i += 1) {
    await page.mouse.move(box.x + 30 + i * 20, box.y + box.height / 2 + (i % 2 ? 15 : -15));
  }
  await page.mouse.up();
  await page.getByRole("button", { name: "Confirmar firma" }).click();
  await expect(page.getByText("Firma lista.")).toBeVisible();
}

test.describe("flujo correctivo completo", () => {
  test.setTimeout(180_000);

  test("cliente.jefe reporta una falla de TR-002 en el portal", async ({ page }) => {
    await login(page, USERS.clientManager);
    await page.goto("/portal/faults/new");
    await page.getByLabel("Sede").selectOption({ label: "Edificio principal" });
    await page.getByLabel("Equipo (opcional)").selectOption(EQUIPMENT.TR002);
    await page.getByLabel("Descripción de la falla").fill(description);
    await page.getByLabel("Urgencia").selectOption({ label: "Alta" });
    await page.getByRole("button", { name: "Enviar reporte" }).click();
    await expect(page.getByRole("status")).toContainText("Reporte enviado.");
  });

  test("líder A crea la correctiva desde el dashboard, solicita aprobación y envía la cotización", async ({
    page,
  }) => {
    await login(page, USERS.leader);
    await page.goto("/dashboard");
    await expect(
      page.getByRole("heading", { level: 2, name: "Reportes de falla abiertos." }),
    ).toBeVisible();
    const report = page.getByRole("listitem").filter({ hasText: description });
    await expect(report).toContainText("TR-002");
    await report.getByRole("link", { name: "Crear orden correctiva" }).click();

    await expect(page).toHaveURL(/\/orders\/new\?/);
    await expect(page.getByLabel(/^TR-002/)).toBeChecked();
    await page.getByLabel("Motivo").fill("Zumbido fuerte reportado por el cliente.");
    await page.getByLabel("Fecha y hora programadas").fill(`${crDate(2)}T10:00`);
    await page.getByLabel("En la cuadrilla: Técnico Dos").check();
    await page.getByLabel("Líder: Técnico Dos").check();
    await page.getByRole("button", { name: "Crear orden" }).click();

    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
    orderId = page.url().split("/").pop() ?? "";
    orderNumber = (await page.getByRole("heading", { level: 1 }).textContent()) ?? "";
    await expect(page.getByText("Diagnóstico", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Solicitar aprobación" }).click();
    await expect(page.getByText("Esperando aprobación", { exact: true })).toBeVisible();

    await page.goto(`/quotes/new?order=${orderId}`);
    await expect(page.getByText(orderNumber, { exact: true })).toBeVisible();
    await page.getByLabel("Descripción").fill("Ajuste y reapriete de conexiones de TR-002");
    await page.getByRole("button", { name: "Crear cotización" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^COT-\d{4}-\d{6}$/);
    quoteId = page.url().split("/").pop() ?? "";

    await page.getByRole("button", { name: "Agregar ítem" }).click();
    const item = page.getByRole("group", { name: "Ítem 1" });
    await item.getByLabel("Descripción").fill("Mano de obra especializada");
    await item.getByLabel("Cantidad").fill("3");
    await item.getByLabel("Precio unitario").fill("25000");
    await page.getByRole("button", { name: "Guardar ítems" }).click();
    await expect(page.getByText("Ítems guardados.")).toBeVisible();
    await page.getByRole("button", { name: "Enviar al cliente" }).click();
    await expect(page.getByText("Enviada", { exact: true })).toBeVisible();

    // El reporte de falla quedó convertido en esta orden.
    const { data } = await supabaseAdmin()
      .from("fault_reports")
      .select("status, converted_work_order_id")
      .eq("description", description)
      .single();
    expect(data).toEqual({ status: "converted", converted_work_order_id: orderId });
  });

  test("cliente.jefe aprueba la cotización y la orden queda «Aprobada»", async ({ page }) => {
    await login(page, USERS.clientManager);
    await page.goto(`/portal/quotes/${quoteId}`);
    await page.getByLabel("Comentario").fill("Proceder.");
    await page.getByRole("button", { name: "Aprobar" }).click();
    await expect(page.getByText("Aprobada", { exact: true })).toBeVisible();
  });

  test("control A programa la orden", async ({ page }) => {
    await login(page, USERS.control);
    await page.goto(`/orders/${orderId}`);
    await expect(page.getByText("Aprobada", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Programar" }).click();
    await expect(page.getByText("Programada", { exact: true })).toBeVisible();
  });

  test("técnico 2 ejecuta la orden y solicita recepción", async ({ page }) => {
    await login(page, USERS.tech2);
    await page.goto(`/tech/orders/${orderId}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(orderNumber);

    await answerSafety(page, "Evalúe los riesgos del sitio", "Confirmar");
    const loto = page.getByRole("listitem").filter({ hasText: "Aplique bloqueo y etiquetado" });
    await loto.getByLabel("Tomar evidencia").setInputFiles("public/brand/simbolo.png");
    await expect(loto.getByText("Evidencia lista")).toBeVisible();
    await answerSafety(page, "Aplique bloqueo y etiquetado", "Confirmar");
    await answerSafety(page, "Verifique ausencia de tensión", "Sí");
    await answerSafety(page, "Confirme el uso del equipo de protección", "Confirmar");
    await page.getByRole("button", { name: "Iniciar trabajo" }).click();
    await expect(page.getByText("En progreso", { exact: true })).toBeVisible();

    await openStep(page, "Checklist");
    await fillMeasure(page, "Tensión primaria", "13.2");
    await fillMeasure(page, "Resistencia de aislamiento", "1800");
    await fillMeasure(page, "Temperatura de aceite", "70");
    const oil = page.getByRole("listitem").filter({ hasText: "Nivel de aceite" });
    await oil.getByLabel("Nivel de aceite").selectOption("Normal");
    await expect(oil.getByText("Guardado", { exact: true })).toBeVisible();

    await openStep(page, "Fotos");
    await page.getByRole("button", { name: "Después", exact: true }).click();
    await page.getByLabel("Descripción").fill("Lectura de aislamiento tras el ajuste");
    const stepSelect = page.getByLabel("Paso del checklist (opcional)");
    const stepValue = await stepSelect
      .locator("option", { hasText: "Resistencia de aislamiento" })
      .getAttribute("value");
    await stepSelect.selectOption(stepValue ?? "");
    await page.getByLabel("Tomar foto").setInputFiles("public/brand/simbolo.png");
    await expect(page.getByText("Foto guardada.")).toBeVisible({ timeout: 30_000 });

    await openStep(page, "Cierre");
    await page.getByRole("button", { name: "Finalizar trabajo" }).click();
    await expect(page.getByText("Finalizada", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Ir a recepción" }).click();
    await page.getByRole("button", { name: "Solicitar recepción" }).click();
    await expect(page.getByText("Pendiente de recepción", { exact: true })).toBeVisible();
  });

  test("cliente.resp recibe el trabajo y la orden queda «Recibida»", async ({ page }) => {
    await login(page, USERS.clientResponsible);
    await page.goto(`/portal/receptions/${orderId}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(orderNumber);
    await page.getByLabel("Aceptado", { exact: true }).check();
    await sign(page);
    await page.getByRole("button", { name: "Registrar recepción" }).click();
    await expect(page.getByText("Recepción registrada.")).toBeVisible({ timeout: 30_000 });

    const { data } = await supabaseAdmin()
      .from("work_orders")
      .select("status, kind, quote_id")
      .eq("id", orderId)
      .single();
    expect(data).toEqual({ status: "accepted", kind: "corrective", quote_id: quoteId });
  });
});
