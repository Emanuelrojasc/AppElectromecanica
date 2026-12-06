import { randomInt, randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { CLIENT_1, login, ORG_A, SITE_1, supabaseAdmin, supabaseAs, USERS } from "./helpers";

const NEW_CODE = "TR-E2E-01";
const SITE_1_LABEL = "Hospital Central — Edificio principal";

/** Borra TR-E2E-01 (y sus datos de placa) para que el spec se pueda repetir sin db:reset. */
async function removeNewEquipment() {
  const admin = supabaseAdmin();
  const { data } = await admin
    .from("equipment")
    .select("id")
    .eq("organization_id", ORG_A)
    .eq("internal_code", NEW_CODE);
  for (const { id } of data ?? []) {
    await admin.from("equipment_attributes").delete().eq("equipment_id", id);
    await admin.from("equipment").delete().eq("id", id);
  }
}

/** Transformador propio de la prueba en la sede 1, creado por el líder con RLS activa. */
async function createOwnTransformer(): Promise<string> {
  const leader = await supabaseAs(USERS.leader);
  const { data: type, error: typeError } = await leader
    .from("equipment_types")
    .select("id")
    .eq("organization_id", ORG_A)
    .eq("code", "transformer")
    .single();
  if (typeError || !type) throw new Error(`tipo transformador: ${typeError?.message}`);
  const { data, error } = await leader
    .from("equipment")
    .insert({
      organization_id: ORG_A,
      client_id: CLIENT_1,
      site_id: SITE_1,
      equipment_type_id: type.id,
      internal_code: `TR-E2E-${randomUUID().slice(0, 8)}`,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(`equipo de prueba: ${error?.message}`);
  return data.id as string;
}

async function fillNewEquipment(page: Page, code: string) {
  await page.goto("/equipment/new");
  await page.getByLabel("Cliente y sede").selectOption({ label: SITE_1_LABEL });
  await page.getByLabel("Tipo de equipo").selectOption({ label: "Transformador" });
  await page.getByLabel("Código interno").fill(code);
  await page.getByRole("button", { name: "Guardar equipo" }).click();
}

test.describe("equipos", () => {
  test.beforeAll(removeNewEquipment);
  test.afterAll(removeNewEquipment);

  test("el líder crea TR-E2E-01 y aparece al filtrar por su cliente", async ({ page }) => {
    await login(page, USERS.leader);
    await fillNewEquipment(page, NEW_CODE);
    await expect(page.getByRole("heading", { level: 1, name: `${NEW_CODE}.` })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Equipo guardado." })).toBeVisible();

    await page.goto("/equipment");
    await page.getByLabel("Cliente", { exact: true }).selectOption({ label: "Hospital Central" });
    await page.getByRole("button", { name: "Filtrar" }).click();
    await expect(page).toHaveURL(new RegExp(`client=${CLIENT_1}`));
    const row = page.getByRole("row").filter({ hasText: NEW_CODE });
    await expect(row).toContainText("Hospital Central");
    await expect(row).toContainText("Operativo");
  });

  test("un dato de placa guardado se ve después de recargar", async ({ page }) => {
    const equipmentId = await createOwnTransformer();
    const power = String(randomInt(100, 2000));

    await login(page, USERS.leader);
    await page.goto(`/equipment/${equipmentId}`);
    const nameplate = page.getByRole("region", { name: "Datos de placa" });
    await nameplate.getByLabel("Potencia nominal (kVA)").fill(power);
    await nameplate.getByRole("button", { name: "Guardar datos de placa" }).click();
    await expect(nameplate.getByRole("status")).toHaveText("Datos de placa guardados.");

    await page.reload();
    await expect(
      page.getByRole("region", { name: "Datos de placa" }).getByLabel("Potencia nominal (kVA)"),
    ).toHaveValue(power);
  });

  test("un código interno repetido muestra el conflicto", async ({ page }) => {
    await login(page, USERS.leader);
    await fillNewEquipment(page, "TR-001");

    await expect(page.getByRole("form", { name: "Guardar equipo" }).getByRole("alert")).toHaveText(
      "Ya existe un equipo con ese código interno.",
    );
  });

  test("el técnico recibe la página 404 en /equipment", async ({ page }) => {
    await login(page, USERS.tech1);

    const response = await page.goto("/equipment");

    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  });
});
