import { randomInt } from "node:crypto";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { login, ORG_A, supabaseAdmin, USERS } from "./helpers";

const FIXTURE = join(process.cwd(), "tests/fixtures/import/clients.csv");
// Identificaciones del fixture (sin guiones, como se guardan) que no deben llegar a la base al validar.
const FIXTURE_IDS = ["3101555001", "112345678", "11234567"];
const HEADER =
  "trade_name,legal_name,id_type,id_number,economic_activity_code,phone,billing_email,preferred_locale";

async function clientsWithIds(ids: string[]) {
  const { data, error } = await supabaseAdmin()
    .from("clients")
    .select("id, id_number")
    .eq("organization_id", ORG_A)
    .in("id_number", ids);
  if (error) throw new Error(`clientes: ${error.message}`);
  return data ?? [];
}

async function removeClients(ids: string[]) {
  await supabaseAdmin().from("clients").delete().eq("organization_id", ORG_A).in("id_number", ids);
}

test.describe("importación", () => {
  test("'Validar' con el CSV de prueba lista la fila 4 y no escribe nada", async ({ page }) => {
    await removeClients(FIXTURE_IDS);
    await login(page, USERS.admin);
    await page.goto("/imports");
    await page.getByLabel("Qué desea importar").selectOption("clients");
    await page.getByLabel("Archivo (.xlsx o .csv)").setInputFiles(FIXTURE);
    await page.getByRole("button", { name: "Validar" }).click();

    const report = page.getByRole("region", { name: "Errores del archivo" });
    const row4 = report
      .getByRole("row")
      .filter({ has: page.getByRole("cell", { name: "4", exact: true }) });
    await expect(row4).toContainText("id_number");
    await expect(report.getByRole("cell", { name: "2", exact: true })).toHaveCount(0);
    expect(await clientsWithIds(FIXTURE_IDS)).toEqual([]);
  });

  test("'Importar' un CSV válido de 2 filas muestra 'Se importaron 2 filas.'", async ({ page }) => {
    const ids = [0, 1].map(() => `3103${String(randomInt(0, 1_000_000)).padStart(6, "0")}`);
    const csv = [
      HEADER,
      `Importado E2E ${ids[0]},,juridica,${ids[0]},,,,es`,
      `Importado E2E ${ids[1]},,juridica,${ids[1]},,2222-4444,importado@e2e.test,en`,
    ].join("\n");

    await login(page, USERS.admin);
    await page.goto("/imports");
    await page.getByLabel("Archivo (.xlsx o .csv)").setInputFiles({
      name: "clientes.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(`${csv}\n`, "utf8"),
    });
    await page.getByRole("button", { name: "Importar" }).click();

    await expect(page.getByRole("status")).toHaveText("Se importaron 2 filas.");
    expect((await clientsWithIds(ids)).map((row) => row.id_number).sort()).toEqual([...ids].sort());
    await removeClients(ids);
  });

  test("la plantilla .xlsx se descarga como adjunto", async ({ page }) => {
    await login(page, USERS.admin);

    const response = await page.request.get("/api/v1/imports/sites?template=xlsx");

    expect(response.status()).toBe(200);
    expect(response.headers()["content-disposition"]).toBe(
      'attachment; filename="plantilla-sites.xlsx"',
    );
  });

  test("el técnico que hace POST a /api/v1/imports/clients recibe 403", async ({
    page,
    baseURL,
  }) => {
    await login(page, USERS.tech1);

    const response = await page.request.post("/api/v1/imports/clients", {
      headers: { origin: baseURL ?? "" },
      multipart: {
        mode: "validate",
        file: { name: "clientes.csv", mimeType: "text/csv", buffer: Buffer.from(`${HEADER}\n`) },
      },
    });

    expect(response.status()).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN");
  });
});
