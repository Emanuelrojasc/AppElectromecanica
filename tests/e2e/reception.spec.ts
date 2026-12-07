import { expect, type Page, test } from "@playwright/test";
import { type CreatedOrder, completedOrder, login, supabaseAdmin, USERS } from "./helpers";

// Dos órdenes propias finalizadas por el técnico 1 (líder): una para la recepción remota y otra para la firma en sitio.
let remote: CreatedOrder;
let onsite: CreatedOrder;

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  remote = await completedOrder();
  onsite = await completedOrder();
});

/** Dibuja un trazo con el mouse dentro del área de firma y lo confirma. */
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
  const confirm = page.getByRole("button", { name: "Confirmar firma" });
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page.getByText("Firma lista.")).toBeVisible();
}

async function requestReception(page: Page, order: CreatedOrder) {
  await page.goto(`/tech/orders/${order.id}/sign`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(order.number);
  await expect(page.getByText("Finalizada", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Solicitar recepción" }).click();
  await expect(page.getByText("Pendiente de recepción", { exact: true })).toBeVisible();
}

async function reports(orderId: string, kind: "draft" | "final") {
  const { data, error } = await supabaseAdmin()
    .from("work_order_reports")
    .select("version, storage_path")
    .eq("work_order_id", orderId)
    .eq("kind", kind);
  expect(error).toBeNull();
  return data ?? [];
}

test.describe("recepción del cliente", () => {
  test("«Solicitar recepción» deja la orden pendiente con un informe borrador", async ({
    page,
  }) => {
    await login(page, USERS.tech1);
    await requestReception(page, remote);
    expect((await reports(remote.id, "draft")).length).toBeGreaterThan(0);

    const redirect = await page.request.get(`/api/v1/orders/${remote.id}/report`, {
      maxRedirects: 0,
    });
    expect(redirect.status()).toBe(302);
    const pdf = await page.request.get(`/api/v1/orders/${remote.id}/report`);
    expect((await pdf.body()).subarray(0, 5).toString("latin1")).toBe("%PDF-");

    const regenerated = await page.request.post(`/api/v1/orders/${remote.id}/report`, {
      headers: { Origin: "http://127.0.0.1:3100" },
    });
    expect(regenerated.status()).toBe(200);
    const body = (await regenerated.json()) as { ok: boolean; data: { version: number } };
    expect(body.ok).toBe(true);
    expect(body.data.version).toBeGreaterThanOrEqual(1);

    const { data: notices } = await supabaseAdmin()
      .from("notifications")
      .select("channel")
      .eq("type", "work_ready")
      .eq("reference_id", remote.id)
      .eq("user_id", USERS.clientResponsible.id);
    expect(notices?.map((n) => n.channel).sort()).toEqual(["email", "in_app"]);
  });

  test("cliente.resp exige observaciones y registra la recepción firmada", async ({ page }) => {
    await login(page, USERS.clientResponsible);
    await page.goto("/portal");
    await page
      .getByRole("list", { name: "Trabajos por recibir" })
      .getByRole("link")
      .filter({ hasText: remote.number })
      .click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(remote.number);

    await page.getByLabel("Aceptado con observaciones").check();
    await page.getByRole("button", { name: "Registrar recepción" }).click();
    await expect(page.getByText("Escriba sus observaciones.")).toBeVisible();

    await page.getByLabel("Observaciones", { exact: true }).fill("Programar cambio de aceite.");
    await sign(page);
    await page.getByRole("button", { name: "Registrar recepción" }).click();
    await expect(page.getByText("Recepción registrada.")).toBeVisible({ timeout: 30_000 });

    await expect.poll(async () => (await reports(remote.id, "final")).length).toBeGreaterThan(0);
    const { data: reception } = await supabaseAdmin()
      .from("work_receptions")
      .select("channel, decision, signature_path")
      .eq("work_order_id", remote.id)
      .single();
    expect(reception?.channel).toBe("remote");
    expect(reception?.decision).toBe("accepted_with_notes");
    expect(reception?.signature_path).toMatch(new RegExp(`/${remote.id}/[^/]+\\.png$`));
  });

  test("cliente.jefe (sin work.accept) recibe la página 404", async ({ page }) => {
    await login(page, USERS.clientManager);
    const response = await page.goto(`/portal/receptions/${remote.id}`);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  });

  test("el técnico líder registra la firma en sitio de Ana Rojas", async ({ page }) => {
    await login(page, USERS.tech1);
    await requestReception(page, onsite);
    await expect(
      page.getByText("También puede esperar la recepción remota del cliente."),
    ).toBeVisible();

    await page.getByLabel("Aceptado", { exact: true }).check();
    await page.getByLabel("Nombre de quien recibe").fill("Ana Rojas");
    await sign(page);
    await page.getByRole("button", { name: "Registrar recepción" }).click();
    await expect(page.getByText("Recibida", { exact: true })).toBeVisible({ timeout: 30_000 });

    const { data } = await supabaseAdmin()
      .from("work_receptions")
      .select("channel, signer_name")
      .eq("work_order_id", onsite.id)
      .single();
    expect(data).toEqual({ channel: "onsite", signer_name: "Ana Rojas" });
  });
});
