import { expect, type Page, test } from "@playwright/test";
import { type CreatedOrder, createPreventiveOrder, login, supabaseAdmin, USERS } from "./helpers";

// Orden propia: preventiva de TR-001 con el técnico 1 como líder asignado.
let order: CreatedOrder;

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  order = await createPreventiveOrder();
});

function step(page: Page, text: string) {
  return page.getByRole("listitem").filter({ hasText: text });
}

async function answer(page: Page, text: string, button: string) {
  const item = step(page, text);
  await item.getByRole("button", { name: button, exact: true }).click();
  await expect(item.getByText(/^Respondido:/)).toBeVisible();
}

test.describe("seguridad previa y detener trabajo", () => {
  test("con críticos pendientes, «Iniciar trabajo» está deshabilitado", async ({ page }) => {
    await login(page, USERS.tech1);
    await page.goto(`/tech/orders/${order.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(order.number);
    await expect(page.getByRole("button", { name: "Iniciar trabajo" })).toBeDisabled();
    await expect(page.getByText("Complete los pasos críticos de seguridad.")).toBeVisible();
  });

  test("un paso con evidencia obligatoria no se guarda sin evidencia", async ({ page }) => {
    await login(page, USERS.tech1);
    await page.goto(`/tech/orders/${order.id}`);
    const loto = step(page, "Aplique bloqueo y etiquetado");
    await loto.getByRole("button", { name: "Confirmar", exact: true }).click();
    await expect(loto.getByText("Adjunte la evidencia de este paso.")).toBeVisible();

    const { data, error } = await supabaseAdmin()
      .from("work_order_safety_results")
      .select("id")
      .eq("work_order_id", order.id);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  test("con todos los pasos respondidos, «Iniciar trabajo» deja la orden En progreso", async ({
    page,
  }) => {
    await login(page, USERS.tech1);
    await page.goto(`/tech/orders/${order.id}`);

    await answer(page, "Evalúe los riesgos del sitio", "Confirmar");

    const loto = step(page, "Aplique bloqueo y etiquetado");
    await loto.getByLabel("Tomar evidencia").setInputFiles("public/brand/simbolo.png");
    await expect(loto.getByText("Evidencia lista")).toBeVisible();
    await answer(page, "Aplique bloqueo y etiquetado", "Confirmar");

    await answer(page, "Verifique ausencia de tensión", "Sí");
    await answer(page, "Confirme el uso del equipo de protección", "Confirmar");

    const start = page.getByRole("button", { name: "Iniciar trabajo" });
    await expect(start).toBeEnabled();
    await start.click();
    await expect(page.getByText("En progreso", { exact: true })).toBeVisible();

    const { data } = await supabaseAdmin()
      .from("work_order_safety_results")
      .select("evidence_path")
      .eq("work_order_id", order.id)
      .not("evidence_path", "is", null);
    expect(data?.[0]?.evidence_path).toMatch(new RegExp(`/${order.id}/safety/`));
  });

  test("«Detener trabajo» exige motivo, deja la orden Detenida y «Reanudar trabajo» la devuelve", async ({
    page,
  }) => {
    await login(page, USERS.tech1);
    await page.goto(`/tech/orders/${order.id}`);

    await page.getByRole("button", { name: "Detener trabajo" }).click();
    const dialog = page.getByRole("dialog", { name: "Detener trabajo" });
    await dialog.getByRole("button", { name: "Detener trabajo" }).click();
    await expect(dialog.getByText("Indique el motivo.")).toBeVisible();

    await dialog.getByLabel("Motivo").fill("Lluvia fuerte en la subestación.");
    await dialog.getByRole("button", { name: "Detener trabajo" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Detenida", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Reanudar trabajo" }).click();
    await expect(page.getByText("En progreso", { exact: true })).toBeVisible();

    const { data: stops } = await supabaseAdmin()
      .from("work_order_stops")
      .select("reason, resumed_at")
      .eq("work_order_id", order.id);
    expect(stops).toHaveLength(1);
    expect(stops?.[0]?.reason).toBe("Lluvia fuerte en la subestación.");
    expect(stops?.[0]?.resumed_at).not.toBeNull();

    const { data: notices } = await supabaseAdmin()
      .from("notifications")
      .select("type, channel")
      .eq("user_id", USERS.leader.id)
      .eq("type", "work_stopped")
      .contains("payload", { work_order_id: order.id });
    expect(notices).toEqual([{ type: "work_stopped", channel: "in_app" }]);
  });

  test("un técnico no asignado recibe la página 404", async ({ page }) => {
    await login(page, USERS.tech2);
    const response = await page.goto(`/tech/orders/${order.id}`);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  });
});
