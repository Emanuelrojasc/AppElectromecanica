import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { crDate, EQUIPMENT, login, supabaseAdmin, USERS } from "./helpers";

// Equipo propio, vencido, en la misma sede que TR-001. No usa TR-001: otros specs le dejan preventivas
// abiertas y compute_preventive_suggestions omite esos equipos.
const internalCode = `PV-${randomUUID()}`;
let equipmentId = "";

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  const admin = supabaseAdmin();
  const { data: base, error } = await admin
    .from("equipment")
    .select("organization_id, client_id, site_id, equipment_type_id")
    .eq("id", EQUIPMENT.TR001)
    .single();
  if (error || !base) throw new Error(`equipo TR-001: ${error?.message}`);

  const inserted = await admin
    .from("equipment")
    .insert({
      ...base,
      internal_code: internalCode,
      preventive_frequency_days: 90,
      last_maintenance_on: crDate(-200),
    })
    .select("id")
    .single();
  if (inserted.error || !inserted.data) {
    throw new Error(`equipo del spec: ${inserted.error?.message}`);
  }
  equipmentId = inserted.data.id;
});

test.describe("sugerencias de preventivo y avisos in-app", () => {
  test("el cron diario sugiere el equipo vencido y el líder lo ve en /preventive", async ({
    page,
    request,
  }) => {
    const res = await request.get("/api/cron/daily", {
      headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.data.suggestions).toBeGreaterThan(0);

    await login(page, USERS.leader);
    await page.goto("/preventive");
    const row = page.getByRole("row").filter({ hasText: internalCode });
    await expect(row).toBeVisible();
    await expect(row.getByText("Calculado")).toBeVisible();
    await expect(row.getByRole("link", { name: "Crear orden" })).toHaveAttribute(
      "href",
      `/orders/new?equipment=${equipmentId}`,
    );
  });

  test("la campana muestra el conteo y «Marcar todo como leído» lo limpia", async ({ page }) => {
    await login(page, USERS.leader);
    await page.goto("/preventive");

    const bell = page.getByRole("button", { name: "Notificaciones" });
    await expect(bell).toHaveText(/\d+/);

    await bell.click();
    await page.getByRole("button", { name: "Marcar todo como leído" }).click();
    await expect(bell).not.toHaveText(/\d/);

    const { count, error } = await supabaseAdmin()
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", USERS.leader.id)
      .eq("channel", "in_app")
      .is("read_at", null);
    expect(error).toBeNull();
    expect(count).toBe(0);

    await page.reload();
    await expect(page.getByRole("button", { name: "Notificaciones" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Notificaciones" })).not.toHaveText(/\d/);
  });

  test("«Descartar» quita la sugerencia tras recargar", async ({ page }) => {
    await login(page, USERS.leader);
    await page.goto("/preventive");
    const row = page.getByRole("row").filter({ hasText: internalCode });
    await row.getByRole("button", { name: "Descartar" }).click();
    await expect(row).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("row").filter({ hasText: internalCode })).toHaveCount(0);
  });

  test("el técnico recibe la página 404 en /preventive", async ({ page }) => {
    await login(page, USERS.tech1);
    const response = await page.goto("/preventive");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  });
});
