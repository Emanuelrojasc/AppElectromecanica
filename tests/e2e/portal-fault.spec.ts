import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { login, ORG_A, supabaseAdmin, USERS } from "./helpers";

test.describe("portal del cliente y reporte de fallas", () => {
  test("cliente.jefe llega a /portal y ve TR-001", async ({ page }) => {
    await login(page, USERS.clientManager);
    await expect(page).toHaveURL(/\/portal$/);
    await expect(page.getByRole("heading", { level: 1, name: "Sus equipos." })).toBeVisible();
    await expect(page.getByRole("cell", { name: "TR-001", exact: true })).toBeVisible();
  });

  test("una descripción corta muestra el error y una válida envía el reporte y el aviso", async ({
    page,
  }) => {
    await login(page, USERS.clientManager);
    await page.goto("/portal/faults/new");

    await page.getByLabel("Sede").selectOption({ label: "Edificio principal" });
    await page.getByLabel("Descripción de la falla").fill("Ruido");
    await page.getByRole("button", { name: "Enviar reporte" }).click();
    await expect(page.getByText("Describa la falla con al menos 10 caracteres.")).toBeVisible();

    const description = `Falla E2E ${randomUUID()}: el transformador hace ruido`;
    await page.getByLabel("Sede").selectOption({ label: "Edificio principal" });
    await page.getByLabel("Descripción de la falla").fill(description);
    await page.getByLabel("Urgencia").selectOption({ label: "Alta" });
    // PNG de 1 × 1 px.
    await page.getByLabel("Fotos (opcional)").setInputFiles({
      name: "falla.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
    await page.getByRole("button", { name: "Enviar reporte" }).click();
    await expect(page.getByRole("status")).toContainText("Reporte enviado.");

    const admin = supabaseAdmin();
    const { data: report, error } = await admin
      .from("fault_reports")
      .select("id, organization_id, urgency, photo_paths")
      .eq("description", description)
      .single();
    expect(error).toBeNull();
    expect(report?.urgency).toBe("high");
    expect(report?.organization_id).toBe(ORG_A);
    expect(report?.photo_paths).toHaveLength(1);
    expect(report?.photo_paths[0]).toMatch(
      new RegExp(`^${report?.organization_id}/${report?.id}/[0-9a-f-]{36}\\.png$`),
    );

    const { data: notification } = await admin
      .from("notifications")
      .select("delivery_status, delivery_attempts, channel")
      .eq("reference_id", report?.id)
      .eq("user_id", USERS.leader.id)
      .eq("type", "fault_report")
      .single();
    expect(notification).toEqual({
      delivery_status: "sent",
      delivery_attempts: 1,
      channel: "email",
    });
  });

  test("un usuario del cliente que abre /dashboard termina en /portal", async ({ page }) => {
    await login(page, USERS.clientManager);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/portal$/);
  });

  test("un usuario interno que abre /portal termina en /dashboard", async ({ page }) => {
    await login(page, USERS.tech1);
    await page.goto("/portal");
    await expect(page).toHaveURL(/\/dashboard$/);
  });
});
