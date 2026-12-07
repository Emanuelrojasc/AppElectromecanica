import { expect, test } from "@playwright/test";
import { crDate, login, USERS } from "./helpers";

const ORDENES_HEADER =
  "organizacion,numero,tipo,estado,prioridad,cliente,sede,provincia,programada,inicio,fin,tecnico_lider";

test.describe("exportaciones de analítica", () => {
  test("el admin A descarga ordenes en CSV con el encabezado exacto", async ({ page }) => {
    await login(page, USERS.admin);
    const response = await page.request.get("/api/v1/exports/ordenes?format=csv");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/csv");
    expect(response.headers()["content-disposition"]).toBe(
      `attachment; filename="ordenes-${crDate()}.csv"`,
    );
    const body = await response.text();
    expect(body.split("\r\n")[0]?.replace(/^﻿/, "")).toBe(ORDENES_HEADER);
    expect(body).toContain("Demo Mantenimiento");
  });

  test("con format=xlsx responde una hoja de cálculo que empieza con PK", async ({ page }) => {
    await login(page, USERS.admin);
    const response = await page.request.get("/api/v1/exports/ordenes?format=xlsx");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("spreadsheetml");
    expect((await response.body()).subarray(0, 2).toString("latin1")).toBe("PK");
  });

  test("una vista desconocida responde 404 y un formato inválido 422", async ({ page }) => {
    await login(page, USERS.admin);
    expect((await page.request.get("/api/v1/exports/inexistente?format=csv")).status()).toBe(404);
    expect((await page.request.get("/api/v1/exports/ordenes?format=pdf")).status()).toBe(422);
  });

  test("el líder A, sin analytics.export, recibe 403", async ({ page }) => {
    await login(page, USERS.leader);
    const response = await page.request.get("/api/v1/exports/ordenes?format=csv");
    expect(response.status()).toBe(403);
  });
});
