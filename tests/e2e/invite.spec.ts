import { createHash, randomBytes, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { DEMO_PASSWORD, login, ORG_A, supabaseAdmin, USERS } from "./helpers";

const INVALID = "Esta invitación ya no es válida. Pida una nueva a su administrador.";

async function technicianRoleId(): Promise<string> {
  const { data, error } = await supabaseAdmin()
    .from("roles")
    .select("id")
    .eq("organization_id", ORG_A)
    .eq("system_key", "technician")
    .single();
  if (error || !data) throw new Error(`rol técnico: ${error?.message}`);
  return data.id as string;
}

test.describe("invitaciones", () => {
  test("el admin invita a un correo nuevo con el rol Técnico", async ({ page }) => {
    const email = `invitado.${randomUUID().slice(0, 8)}@demo.mmi.test`;
    await login(page, USERS.admin);
    await page.goto("/settings/users");

    await page.getByLabel("Correo electrónico").fill(email);
    await page.getByRole("checkbox", { name: "Técnico" }).check();
    await page.getByRole("button", { name: "Enviar invitación" }).click();

    await expect(page.getByRole("status").filter({ hasText: "Invitación enviada." })).toBeVisible();

    const { data, error } = await supabaseAdmin()
      .from("invitations")
      .select("token_hash, organization_id")
      .eq("email", email);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data?.[0]?.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(data?.[0]?.organization_id).toBe(ORG_A);
  });

  test("un usuario existente acepta su invitación una sola vez", async ({ page }) => {
    const admin = supabaseAdmin();
    const email = `existente.${randomUUID().slice(0, 8)}@demo.mmi.test`;
    const created = await admin.auth.admin.createUser({
      email,
      password: DEMO_PASSWORD,
      email_confirm: true,
    });
    expect(created.error).toBeNull();
    const userId = created.data.user?.id ?? "";

    const token = randomBytes(32).toString("base64url");
    const inserted = await admin.from("invitations").insert({
      organization_id: ORG_A,
      email,
      role_ids: [await technicianRoleId()],
      token_hash: createHash("sha256").update(token).digest("hex"),
    });
    expect(inserted.error).toBeNull();

    await login(page, email);
    await page.goto(`/accept-invite?token=${token}`);
    await page.getByRole("button", { name: "Aceptar y entrar" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    const membership = await admin
      .from("organization_memberships")
      .select("status")
      .eq("organization_id", ORG_A)
      .eq("user_id", userId)
      .single();
    expect(membership.data?.status).toBe("active");

    await page.goto(`/accept-invite?token=${token}`);
    await page.getByRole("button", { name: "Aceptar y entrar" }).click();
    await expect(page.getByRole("alert").filter({ hasText: INVALID })).toHaveText(INVALID);
  });

  test("el enlace del correo de invitación lleva a /accept-invite y la acepta", async ({
    page,
  }) => {
    const admin = supabaseAdmin();
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://127.0.0.1:3000";
    const email = `correo.${randomUUID().slice(0, 8)}@demo.mmi.test`;
    const token = randomBytes(32).toString("base64url");
    const inserted = await admin.from("invitations").insert({
      organization_id: ORG_A,
      email,
      role_ids: [await technicianRoleId()],
      token_hash: createHash("sha256").update(token).digest("hex"),
    });
    expect(inserted.error).toBeNull();

    // Mismo enlace que arma supabase/templates/invite.html: next={{ .RedirectTo }} sin codificar.
    const redirectTo = `${site}/accept-invite?token=${token}`;
    const link = await admin.auth.admin.generateLink({
      type: "invite",
      email,
      options: { redirectTo },
    });
    expect(link.error).toBeNull();
    const tokenHash = link.data.properties?.hashed_token ?? "";

    await page.goto(`/auth/confirm?token_hash=${tokenHash}&type=invite&next=${redirectTo}`);
    await expect(page).toHaveURL(new RegExp(`/accept-invite\\?token=${token}$`));

    await page.getByLabel("Contraseña nueva (opcional)").fill("Invitado-Clave-2026!");
    await page.getByRole("button", { name: "Aceptar y entrar" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("sin sesión, /accept-invite manda a /login conservando el enlace", async ({ page }) => {
    await page.goto("/accept-invite?token=abc");

    await expect(page).toHaveURL(/\/login\?next=/);
    expect(new URL(page.url()).searchParams.get("next")).toBe("/accept-invite?token=abc");
  });

  test("el técnico recibe la página 404 en /settings/users", async ({ page }) => {
    await login(page, USERS.tech1);

    const response = await page.goto("/settings/users");

    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  });
});
