import { type Browser, expect, type Page, test } from "@playwright/test";
import { acceptedOrder, login, type SeedUser, USERS } from "./helpers";

/** Página con la sesión de un usuario sembrado, en su propio contexto (cookies separadas). */
async function pageAs(browser: Browser, user: SeedUser): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await login(page, user);
  return page;
}

test.describe("calificaciones y reclamos", () => {
  test("el cliente califica y reclama; el admin asigna y pasa a «En revisión»; el técnico recibe 404", async ({
    browser,
  }) => {
    const order = await acceptedOrder();

    // cliente.jefe califica la orden recibida con 4.
    const client = await pageAs(browser, USERS.clientManager);
    await client.goto(`/portal/orders/${order.id}/rate`);
    await expect(client.getByRole("heading", { level: 1 })).toHaveText(`${order.number}.`);
    await client.getByRole("radio", { name: "4 – Bueno" }).check();
    await client.getByLabel("Comentario (opcional)").fill("Buen trabajo del equipo.");
    await client.getByRole("button", { name: "Enviar calificación" }).click();
    await expect(client.getByText("Gracias por su calificación.")).toBeVisible();

    // Presenta un reclamo y ve el folio RC-.
    const complaintForm = client.getByRole("form", { name: "Presentar reclamo" });
    await complaintForm.getByLabel("Categoría").selectOption({ label: "Calidad del trabajo" });
    await complaintForm
      .getByLabel("Descripción")
      .fill("El transformador volvió a calentarse al día siguiente del mantenimiento.");
    await complaintForm.getByRole("button", { name: "Presentar reclamo" }).click();
    const filed = client.getByText(/^Reclamo registrado con el folio RC-\d{4}-\d{6}\.$/);
    await expect(filed).toBeVisible();
    const folio = ((await filed.textContent()) ?? "").match(/RC-\d{4}-\d{6}/)?.[0] ?? "";
    expect(folio).toMatch(/^RC-/);

    // Admin A ve el folio en /complaints, lo asigna al líder A y lo pasa a "En revisión".
    const admin = await pageAs(browser, USERS.admin);
    await admin.goto("/complaints");
    await admin.getByRole("link", { name: folio }).click();
    await expect(admin.getByRole("heading", { level: 1 })).toHaveText(`${folio}.`);

    await admin.getByLabel("Asignar a").selectOption({ label: "Líder Demo" });
    await admin.getByRole("button", { name: "Asignar", exact: true }).click();
    await expect(admin.getByRole("status")).toHaveText("Reclamo asignado.");

    await admin.getByLabel("Estado", { exact: true }).selectOption({ label: "En revisión" });
    await admin.getByLabel("Nota (opcional)").fill("Se revisará con el técnico de la orden.");
    await admin.getByRole("button", { name: "Cambiar estado" }).click();
    await expect(admin.getByRole("status")).toHaveText("Estado actualizado.");

    const timeline = admin.getByRole("list", { name: "Línea de tiempo" });
    await expect(timeline).toContainText("Asignado a Líder Demo");
    await expect(timeline).toContainText("Abierto → En revisión");
    await expect(timeline).toContainText("Se revisará con el técnico de la orden.");

    // El técnico 1 no tiene complaints.manage: /complaints responde la página 404.
    const tech = await pageAs(browser, USERS.tech1);
    const response = await tech.goto("/complaints");
    expect(response?.status()).toBe(404);
    await expect(tech.getByRole("heading", { name: "404" })).toBeVisible();
  });
});
