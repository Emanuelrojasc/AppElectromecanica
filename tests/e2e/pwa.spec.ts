import { expect, test } from "@playwright/test";

test("el manifest responde con nombre y modo standalone", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(body.name).toBe("My Maintenance Intelligence");
  expect(body.display).toBe("standalone");
});

test("sw.js responde como JavaScript", async ({ request }) => {
  const res = await request.get("/sw.js");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toMatch(/javascript/);
});

test("/login registra el service worker en el build de producción", async ({ page }) => {
  await page.goto("/login");
  const registered = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return Boolean(registration.active);
  });
  expect(registered).toBe(true);
});
