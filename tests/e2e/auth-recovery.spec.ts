import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { supabaseAdmin, USERS } from "./helpers";

const SENT = "Si el correo existe, le enviamos un enlace.";
const LINK_INVALID = "El enlace no es válido o venció. Solicite uno nuevo.";

async function requestReset(page: Page, email: string) {
  await page.goto("/forgot-password");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  return page.getByRole("status").filter({ hasText: SENT });
}

test.describe("recuperación de contraseña", () => {
  test("responde el mismo mensaje con un correo registrado y con uno inexistente", async ({
    page,
  }) => {
    const registered = await requestReset(page, USERS.tech2.email);
    await expect(registered).toHaveText(SENT);

    const unknown = await requestReset(page, `nadie-${randomUUID()}@mmi.test`);
    await expect(unknown).toHaveText(SENT);
  });

  test("un token_hash inválido en /auth/confirm lleva a /forgot-password?error=link_invalid", async ({
    page,
  }) => {
    await page.goto("/auth/confirm?token_hash=token-invalido&type=recovery&next=/reset-password");

    await expect(page).toHaveURL(/\/forgot-password\?error=link_invalid$/);
    await expect(page.getByRole("alert").filter({ hasText: LINK_INVALID })).toHaveText(
      LINK_INVALID,
    );
  });

  test("/reset-password sin sesión muestra el enlace inválido y lleva a /forgot-password", async ({
    page,
  }) => {
    await page.goto("/reset-password");

    await expect(page.getByRole("alert").filter({ hasText: LINK_INVALID })).toHaveText(
      LINK_INVALID,
    );
    await expect(page.getByRole("link", { name: "Solicitar un enlace nuevo" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
  });

  test("un enlace de recuperación válido permite guardar una contraseña nueva", async ({
    page,
  }) => {
    const admin = supabaseAdmin();
    const email = `recuperacion-${randomUUID()}@mmi.test`;
    const created = await admin.auth.admin.createUser({
      email,
      password: `Inicial-${randomUUID()}`,
      email_confirm: true,
    });
    expect(created.error).toBeNull();

    const link = await admin.auth.admin.generateLink({ type: "recovery", email });
    expect(link.error).toBeNull();
    const tokenHash = link.data.properties?.hashed_token ?? "";

    await page.goto(`/auth/confirm?token_hash=${tokenHash}&type=recovery&next=/reset-password`);
    await expect(page).toHaveURL(/\/reset-password$/);

    await page.getByLabel("Contraseña nueva").fill("corta");
    await page.getByLabel("Confirmar contraseña").fill("corta");
    await page.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(page.getByText("La contraseña debe tener al menos 8 caracteres.")).toBeVisible();

    await page.getByLabel("Contraseña nueva").fill("Nueva-Clave-2026!");
    await page.getByLabel("Confirmar contraseña").fill("Otra-Clave-2026!");
    await page.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(page.getByText("Las contraseñas no coinciden.")).toBeVisible();

    await page.getByLabel("Contraseña nueva").fill("Nueva-Clave-2026!");
    await page.getByLabel("Confirmar contraseña").fill("Nueva-Clave-2026!");
    await page.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await admin.auth.admin.deleteUser(created.data.user?.id ?? "");
  });
});
