import { randomInt, randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { login, ORG_A, supabaseAdmin, supabaseAs, USERS } from "./helpers";

const CLIENT_NAME = "Clínica E2E";
const CLIENT_ID_NUMBER = "3101123456";

/** Borra "Clínica E2E" con sus sedes y contactos para que el spec se pueda repetir sin db:reset. */
async function removeFixedClient() {
  const admin = supabaseAdmin();
  const { data } = await admin
    .from("clients")
    .select("id")
    .eq("organization_id", ORG_A)
    .eq("id_number", CLIENT_ID_NUMBER);
  for (const { id } of data ?? []) {
    await admin.from("client_contacts").delete().eq("client_id", id);
    await admin.from("client_sites").delete().eq("client_id", id);
    await admin.from("clients").delete().eq("id", id);
  }
}

/** Cliente propio de la prueba (cédula jurídica única), creado por el líder con RLS activa. */
async function createOwnClient(): Promise<string> {
  const leader = await supabaseAs(USERS.leader);
  const { data, error } = await leader
    .from("clients")
    .insert({
      organization_id: ORG_A,
      trade_name: `Cliente E2E ${randomUUID().slice(0, 8)}`,
      id_type: "juridica",
      id_number: `3102${String(randomInt(0, 1_000_000)).padStart(6, "0")}`,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(`cliente de prueba: ${error?.message}`);
  return data.id as string;
}

function contactForm(page: Page) {
  return page.getByRole("form", { name: "Nuevo contacto" });
}

test.describe("sedes y contactos de un cliente", () => {
  test.beforeAll(removeFixedClient);
  test.afterAll(removeFixedClient);

  test("el líder crea cliente, sede y contacto principal y los ve en el detalle", async ({
    page,
  }) => {
    await login(page, USERS.leader);
    await page.goto("/clients/new");
    await page.getByLabel("Nombre comercial").fill(CLIENT_NAME);
    await page.getByLabel("Tipo de identificación").selectOption("juridica");
    await page.getByLabel("Identificación", { exact: true }).fill(CLIENT_ID_NUMBER);
    await page.getByRole("button", { name: "Guardar cliente" }).click();
    await expect(page.getByRole("heading", { level: 1, name: `${CLIENT_NAME}.` })).toBeVisible();

    const siteForm = page.getByRole("form", { name: "Nueva sede" });
    await siteForm.getByLabel("Nombre de la sede").fill("Sede Central E2E");
    await siteForm.getByRole("combobox", { name: "Provincia" }).click();
    await page.getByRole("option", { name: "San José" }).click();
    await siteForm.getByLabel("Cantón").fill("San José");
    await siteForm.getByLabel("Distrito").fill("Carmen");
    await siteForm.getByRole("button", { name: "Guardar sede" }).click();
    await expect(siteForm.getByRole("status")).toHaveText("Sede guardada.");

    const form = contactForm(page);
    await form.getByLabel("Nombre del contacto").fill("Ana Mora E2E");
    await form.getByLabel("Correo del contacto").fill("ana.mora.e2e@example.com");
    await form.getByRole("checkbox", { name: "Contacto principal" }).click();
    await form.getByRole("button", { name: "Guardar contacto" }).click();
    await expect(form.getByRole("status")).toHaveText("Contacto guardado.");

    await page.reload();
    const sites = page.getByRole("region", { name: "Sedes" });
    await expect(sites.getByRole("listitem").filter({ hasText: "Sede Central E2E" })).toContainText(
      "Carmen, San José",
    );
    const contact = page
      .getByRole("region", { name: "Contactos" })
      .getByRole("listitem")
      .filter({ hasText: "Ana Mora E2E" });
    await expect(contact).toContainText("Principal");
  });

  test("un segundo contacto principal muestra el conflicto", async ({ page }) => {
    const clientId = await createOwnClient();
    const leader = await supabaseAs(USERS.leader);
    const first = await leader.from("client_contacts").insert({
      organization_id: ORG_A,
      client_id: clientId,
      name: "Primer principal E2E",
      is_primary: true,
    });
    expect(first.error).toBeNull();

    await login(page, USERS.leader);
    await page.goto(`/clients/${clientId}`);
    const form = contactForm(page);
    await form.getByLabel("Nombre del contacto").fill("Segundo principal E2E");
    await form.getByRole("checkbox", { name: "Contacto principal" }).click();
    await form.getByRole("button", { name: "Guardar contacto" }).click();

    await expect(form.getByRole("alert")).toHaveText("Ese cliente ya tiene un contacto principal.");
  });

  test("'Recibe informes' sin correo muestra el error y no envía", async ({ page }) => {
    const clientId = await createOwnClient();

    await login(page, USERS.leader);
    await page.goto(`/clients/${clientId}`);
    const form = contactForm(page);
    await form.getByLabel("Nombre del contacto").fill("Sin correo E2E");
    await form.getByRole("checkbox", { name: "Recibe informes" }).click();
    await form.getByRole("button", { name: "Guardar contacto" }).click();

    await expect(form.getByText("Indique un correo para enviar informes.")).toBeVisible();
    await expect(form.getByLabel("Correo del contacto")).toHaveAttribute("aria-invalid", "true");
    const { count } = await supabaseAdmin()
      .from("client_contacts")
      .select("id", { count: "exact", head: true })
      .eq("client_id", clientId);
    expect(count).toBe(0);
  });

  test("cliente.jefe termina en /portal al abrir /clients", async ({ page }) => {
    await login(page, USERS.clientManager);
    await page.goto("/clients");
    await expect(page).toHaveURL(/\/portal(\?|$|\/)/);
  });
});
