import { expect, test } from "@playwright/test";
import { crDate, EQUIPMENT, login, supabaseAdmin, USERS } from "./helpers";

const NAME = "Aceite dieléctrico";

/** Hoy en Costa Rica menos 9 años y 6 meses (YYYY-MM-DD). */
function nineYearsSixMonthsAgo(): string {
  const [y, m, d] = crDate().split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y - 9, m - 1 - 6, 1));
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(d, lastDay));
  return date.toISOString().slice(0, 10);
}

// La suite completa corre sobre una sola db:reset: se retiran los componentes con este nombre que haya dejado
// una corrida anterior en TR-001, para que la fila sea única.
test.beforeAll(async () => {
  const { error } = await supabaseAdmin()
    .from("equipment_components")
    .update({ is_active: false })
    .eq("equipment_id", EQUIPMENT.TR001)
    .eq("name", NAME);
  if (error) throw new Error(`No se pudieron retirar componentes previos: ${error.message}`);
});

test.describe("vida útil de componentes", () => {
  test("un componente con 95 % consumido muestra rojo; al registrar su reemplazo hoy pasa a verde", async ({
    page,
  }) => {
    await login(page, USERS.admin);
    await page.goto(`/equipment/${EQUIPMENT.TR001}/components`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("TR-001.");

    // Admin A agrega "Aceite dieléctrico" instalado hace 9 años y 6 meses, con vida de 10 años.
    const add = page.getByRole("form", { name: "Agregar componente" });
    await add.getByLabel("Nombre").fill(NAME);
    await add.getByLabel("Fecha de instalación").fill(nineYearsSixMonthsAgo());
    await add.getByLabel("Vida útil (años)").fill("10");
    await add.getByRole("button", { name: "Agregar componente" }).click();
    await expect(page.getByRole("status")).toHaveText("Componente agregado.");

    const card = page.getByRole("listitem", { name: NAME });
    await expect(card).toContainText("Rojo – reemplazo recomendado");
    await expect(
      card.getByRole("region", { name: `Historial de reemplazos: ${NAME}` }),
    ).toContainText("Sin reemplazos registrados.");

    // "Registrar reemplazo" con la fecha de hoy (valor por defecto) y un motivo.
    const replace = page.getByRole("form", { name: `Registrar reemplazo: ${NAME}` });
    await expect(replace.getByLabel("Fecha del reemplazo")).toHaveValue(crDate());
    await replace.getByLabel("Motivo").fill("Cambio de aceite por análisis cromatográfico");
    await replace.getByRole("button", { name: "Registrar reemplazo" }).click();
    await expect(page.getByRole("status")).toHaveText("Reemplazo registrado.");

    await expect(card).toContainText("Verde – en vida útil");
    await expect(
      card.getByRole("region", { name: `Historial de reemplazos: ${NAME}` }),
    ).toContainText("Cambio de aceite por análisis cromatográfico");
  });
});
