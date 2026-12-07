import { expect, type Page, test } from "@playwright/test";
import { CLIENT_1, crDate, EQUIPMENT, login, SITE_1, USERS } from "./helpers";

// Flujo preventivo completo por la interfaz, de la creación a la recepción firmada:
// líder A crea → técnico 1 ejecuta (seguridad, checklist en rango, foto del paso que la exige, actividad, cierre,
// solicitud de recepción) → cliente.resp acepta con firma → informe final en PDF → historial del equipo.

const SAN_JOSE = { latitude: 9.9281, longitude: -84.0907, accuracy: 20 };

test.describe.configure({ mode: "serial" });
test.use({ geolocation: SAN_JOSE, permissions: ["geolocation"] });

let orderId = "";
let orderNumber = "";

/** Paso de seguridad por su instrucción: lo responde y espera la confirmación. */
async function answerSafety(page: Page, text: string, button: string) {
  const item = page.getByRole("listitem").filter({ hasText: text });
  await item.getByRole("button", { name: button, exact: true }).click();
  await expect(item.getByText(/^Respondido:/)).toBeVisible();
}

async function openStep(page: Page, step: string) {
  await page.getByRole("button", { name: step, exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: step })).toBeVisible();
}

/** Campo del checklist: escribe el valor, sale del campo y espera «Guardado». */
async function fillMeasure(page: Page, name: string, value: string) {
  const field = page.getByRole("listitem").filter({ hasText: name });
  await field.getByLabel(name).fill(value);
  await field.getByLabel(name).blur();
  await expect(field.getByText("Guardado", { exact: true })).toBeVisible();
  await expect(field.getByText(/Fuera de rango/)).toHaveCount(0);
}

/** Dibuja un trazo en el área de firma y lo confirma. */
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

test.describe("flujo preventivo completo", () => {
  test.setTimeout(180_000);

  test("líder A crea la preventiva de TR-001 con técnico 1 como líder", async ({ page }) => {
    await login(page, USERS.leader);
    await page.goto(`/orders/new?client=${CLIENT_1}&site=${SITE_1}`);
    await page.getByLabel(/^TR-001/).check();
    await page.getByLabel("Fecha y hora programadas").fill(`${crDate(1)}T08:00`);
    await page.getByLabel("En la cuadrilla: Técnico Uno").check();
    await page.getByLabel("Líder: Técnico Uno").check();
    await page.getByRole("button", { name: "Crear orden" }).click();

    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
    orderId = page.url().split("/").pop() ?? "";
    orderNumber = (await page.getByRole("heading", { level: 1 }).textContent()) ?? "";
    expect(orderNumber).toMatch(/^OT-\d{4}-\d{6}$/);
    await expect(page.getByText("Programada", { exact: true })).toBeVisible();
  });

  test("técnico 1 completa seguridad, checklist, foto, actividad y cierre", async ({ page }) => {
    await login(page, USERS.tech1);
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
    await fillMeasure(page, "Resistencia de aislamiento", "1500");
    await fillMeasure(page, "Temperatura de aceite", "65");
    const oil = page.getByRole("listitem").filter({ hasText: "Nivel de aceite" });
    await oil.getByLabel("Nivel de aceite").selectOption("Normal");
    await expect(oil.getByText("Guardado", { exact: true })).toBeVisible();

    // El paso de resistencia de aislamiento exige foto: se toma en el paso Fotos, asociada a ese paso.
    await openStep(page, "Fotos");
    await page.getByRole("button", { name: "Durante", exact: true }).click();
    await page.getByLabel("Descripción").fill("Lectura del megóhmetro");
    const stepSelect = page.getByLabel("Paso del checklist (opcional)");
    const stepValue = await stepSelect
      .locator("option", { hasText: "Resistencia de aislamiento" })
      .getAttribute("value");
    await stepSelect.selectOption(stepValue ?? "");
    await page.getByLabel("Tomar foto").setInputFiles("public/brand/simbolo.png");
    await expect(page.getByText("Foto guardada.")).toBeVisible({ timeout: 30_000 });

    await openStep(page, "Actividades");
    await page.getByLabel("Nueva actividad").fill("Limpieza y reapriete de bornes");
    await page.getByRole("button", { name: "Agregar actividad" }).click();
    await expect(
      page
        .getByRole("list", { name: "Actividades realizadas" })
        .getByText("Limpieza y reapriete de bornes", { exact: true }),
    ).toBeVisible();

    await openStep(page, "Cierre");
    const finish = page.getByRole("button", { name: "Finalizar trabajo" });
    await expect(finish).toBeEnabled();
    await finish.click();
    await expect(page.getByText("Finalizada", { exact: true })).toBeVisible();

    await page.getByRole("link", { name: "Ir a recepción" }).click();
    await expect(page).toHaveURL(new RegExp(`/tech/orders/${orderId}/sign$`));
    await page.getByRole("button", { name: "Solicitar recepción" }).click();
    await expect(page.getByText("Pendiente de recepción", { exact: true })).toBeVisible();
  });

  test("cliente.resp acepta el trabajo con firma en el portal", async ({ page }) => {
    await login(page, USERS.clientResponsible);
    await page.goto("/portal");
    await page
      .getByRole("list", { name: "Trabajos por recibir" })
      .getByRole("link")
      .filter({ hasText: orderNumber })
      .click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(orderNumber);
    await page.getByLabel("Aceptado", { exact: true }).check();
    await sign(page);
    await page.getByRole("button", { name: "Registrar recepción" }).click();
    await expect(page.getByText("Recepción registrada.")).toBeVisible({ timeout: 30_000 });
  });

  test("líder A descarga el informe final en PDF y el historial lista la orden «Recibida»", async ({
    page,
  }) => {
    await login(page, USERS.leader);
    await page.goto(`/orders/${orderId}`);
    await expect(page.getByText("Recibida", { exact: true })).toBeVisible();

    const redirect = await page.request.get(`/api/v1/orders/${orderId}/report`, {
      maxRedirects: 0,
    });
    expect(redirect.status()).toBe(302);
    // El informe final se genera al registrar la recepción; puede tardar un momento.
    await expect
      .poll(async () => {
        const pdf = await page.request.get(`/api/v1/orders/${orderId}/report`);
        return (await pdf.body()).subarray(0, 5).toString("latin1");
      })
      .toBe("%PDF-");

    await page.goto(`/equipment/${EQUIPMENT.TR001}/history`);
    const row = page.getByRole("row").filter({ hasText: orderNumber });
    await expect(row.getByRole("link", { name: orderNumber })).toBeVisible();
    await expect(row.getByText("Recibida", { exact: true })).toBeVisible();
  });
});
