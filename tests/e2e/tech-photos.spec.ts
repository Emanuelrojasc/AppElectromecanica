import { expect, type Page, test } from "@playwright/test";
import { type CreatedOrder, login, ORG_A, startedOrder, supabaseAdmin, USERS } from "./helpers";

// Orden propia en progreso con el técnico 1 asignado. La política GPS de ORG_A se fija en 'optional' al
// empezar y se restaura al terminar, porque una prueba la cambia a 'required'.
let order: CreatedOrder;

const GPS_REQUIRED =
  "Esta organización exige ubicación GPS en las fotos. Active la ubicación e intente de nuevo.";
const SAN_JOSE = { latitude: 9.9281, longitude: -84.0907 };

test.describe.configure({ mode: "serial" });

async function setGpsPolicy(policy: "optional" | "required") {
  const { error } = await supabaseAdmin()
    .from("organizations")
    .update({ gps_policy: policy })
    .eq("id", ORG_A);
  expect(error).toBeNull();
}

test.beforeAll(async () => {
  await setGpsPolicy("optional");
  order = await startedOrder();
});

test.afterAll(async () => {
  await setGpsPolicy("optional");
});

async function openPhotos(page: Page) {
  await login(page, USERS.tech1);
  await page.goto(`/tech/orders/${order.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(order.number);
  await page.getByRole("button", { name: "Fotos", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Fotos" })).toBeVisible();
}

async function takePhoto(page: Page, moment: string, description: string) {
  await page.getByRole("button", { name: moment, exact: true }).click();
  await page.getByLabel("Descripción").fill(description);
  await page.getByLabel("Tomar foto").setInputFiles("public/brand/simbolo.png");
}

function galleryItem(page: Page, description: string) {
  return page
    .getByRole("list", { name: "Fotos de la orden" })
    .getByRole("listitem")
    .filter({ hasText: description });
}

test.describe("con ubicación precisa (20 m)", () => {
  test.use({ geolocation: { ...SAN_JOSE, accuracy: 20 }, permissions: ["geolocation"] });

  test("la foto aparece en la galería con «GPS ok»", async ({ page }) => {
    const description = `Tablero antes de limpieza ${crypto.randomUUID().slice(0, 8)}`;
    await openPhotos(page);
    await takePhoto(page, "Antes", description);
    await expect(page.getByText("Foto guardada.")).toBeVisible({ timeout: 30_000 });
    const item = galleryItem(page, description);
    await expect(item.getByText("GPS ok", { exact: true })).toBeVisible();
    await expect(item.getByText("Antes", { exact: true })).toBeVisible();

    const { data } = await supabaseAdmin()
      .from("work_order_photos")
      .select("gps_status, moment, storage_path")
      .eq("work_order_id", order.id)
      .eq("description", description);
    expect(data).toHaveLength(1);
    expect(data?.[0]?.gps_status).toBe("ok");
    expect(data?.[0]?.moment).toBe("before");
    expect(data?.[0]?.storage_path).toMatch(new RegExp(`^${ORG_A}/${order.id}/[^/]+\\.jpg$`));
  });
});

test.describe("con ubicación imprecisa (150 m)", () => {
  test.use({ geolocation: { ...SAN_JOSE, accuracy: 150 }, permissions: ["geolocation"] });

  test("la foto nueva queda marcada «GPS impreciso»", async ({ page }) => {
    const description = `Bornes durante el ajuste ${crypto.randomUUID().slice(0, 8)}`;
    await openPhotos(page);
    await takePhoto(page, "Durante", description);
    await expect(page.getByText("Foto guardada.")).toBeVisible({ timeout: 30_000 });
    await expect(galleryItem(page, description).getByText("GPS impreciso")).toBeVisible();
  });
});

test.describe("sin permiso de ubicación", () => {
  test.use({ permissions: [] });

  test("con GPS obligatorio muestra el aviso y no guarda la foto", async ({ page }) => {
    await setGpsPolicy("required");
    try {
      const description = `Sin ubicación ${crypto.randomUUID().slice(0, 8)}`;
      await openPhotos(page);
      await takePhoto(page, "Después", description);
      await expect(page.getByRole("alert").filter({ hasText: GPS_REQUIRED })).toBeVisible({
        timeout: 30_000,
      });

      const { data, error } = await supabaseAdmin()
        .from("work_order_photos")
        .select("id")
        .eq("work_order_id", order.id)
        .eq("description", description);
      expect(error).toBeNull();
      expect(data).toEqual([]);
    } finally {
      await setGpsPolicy("optional");
    }
  });
});
