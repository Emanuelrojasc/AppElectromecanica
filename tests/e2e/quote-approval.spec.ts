import { expect, test } from "@playwright/test";
import { type CreatedQuote, login, sentQuote, supabaseAdmin, USERS } from "./helpers";

// Cada prueba usa su propia cotización enviada al cliente 1, enlazada a una correctiva en "Esperando aprobación".

test.describe("aprobación de cotizaciones en el portal", () => {
  let quote: CreatedQuote;

  test.beforeEach(async () => {
    quote = await sentQuote();
  });

  test("cliente.jefe descarga el PDF: 302 a una URL firmada que empieza con %PDF-", async ({
    page,
  }) => {
    await login(page, USERS.clientManager);
    const response = await page.request.get(`/api/v1/quotes/${quote.id}/pdf`, { maxRedirects: 0 });
    expect(response.status()).toBe(302);
    const location = response.headers().location ?? "";
    expect(location).toContain("token=");

    const pdf = await page.request.get(location);
    expect(pdf.status()).toBe(200);
    const body = await pdf.body();
    expect(body.subarray(0, 5).toString("latin1")).toBe("%PDF-");

    // La página ofrece el mismo enlace.
    await page.goto(`/portal/quotes/${quote.id}`);
    await expect(page.getByRole("link", { name: "Descargar PDF" })).toHaveAttribute(
      "href",
      `/api/v1/quotes/${quote.id}/pdf`,
    );
  });

  test("rechazar sin comentario muestra «Indique el motivo del rechazo.» y no decide", async ({
    page,
  }) => {
    await login(page, USERS.clientManager);
    await page.goto(`/portal/quotes/${quote.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(quote.number);
    await page.getByRole("button", { name: "Rechazar" }).click();
    await expect(page.getByText("Indique el motivo del rechazo.")).toBeVisible();

    const { data } = await supabaseAdmin()
      .from("quotes")
      .select("status")
      .eq("id", quote.id)
      .single();
    expect(data?.status).toBe("sent");
  });

  test("cliente.jefe aprueba: «Aprobada» y la orden enlazada pasa a approved", async ({ page }) => {
    await login(page, USERS.clientManager);
    await page.goto(`/portal/quotes/${quote.id}`);
    await page.getByLabel("Comentario").fill("Proceder con el cambio.");
    await page.getByRole("button", { name: "Aprobar" }).click();
    await expect(page.getByText("Aprobada", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Aprobar" })).toHaveCount(0);

    const admin = supabaseAdmin();
    const { data: order } = await admin
      .from("work_orders")
      .select("status, quote_id")
      .eq("id", quote.orderId)
      .single();
    expect(order).toEqual({ status: "approved", quote_id: quote.id });
    const { data: notice } = await admin
      .from("notifications")
      .select("user_id")
      .eq("type", "quote_decided")
      .eq("reference_id", quote.id);
    expect(notice).toEqual([{ user_id: USERS.leader.id }]);
  });

  test("cliente2.jefe recibe la página 404", async ({ page }) => {
    await login(page, USERS.client2Manager);
    const response = await page.goto(`/portal/quotes/${quote.id}`);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();

    const pdf = await page.request.get(`/api/v1/quotes/${quote.id}/pdf`, { maxRedirects: 0 });
    expect(pdf.status()).toBe(404);
  });

  test("cliente.resp no ve los botones Aprobar ni Rechazar", async ({ page }) => {
    await login(page, USERS.clientResponsible);
    await page.goto(`/portal/quotes/${quote.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Aprobar" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Rechazar" })).toHaveCount(0);
  });
});
