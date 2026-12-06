// Service worker mínimo de My Maintenance Intelligence (escrito a mano, sin librerías).
// No hay modo offline en v1: no cachea datos ni API. Solo atiende navegaciones con red primero y,
// si la red falla, muestra una página mínima "Sin conexión".

const OFFLINE_HTML = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sin conexión · My Maintenance Intelligence</title>
<style>
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
         font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
         background: #FAFAF7; color: #0E2C4F; padding: 24px; box-sizing: border-box; }
  main { max-width: 420px; text-align: center; }
  h1 { font-size: 24px; margin: 0 0 12px; }
  p { color: #5C6478; line-height: 1.6; margin: 0; }
</style>
</head>
<body>
<main>
  <h1>Sin conexión.</h1>
  <p>Revise su conexión a internet y vuelva a intentarlo. Los borradores guardados en este dispositivo se conservan.</p>
</main>
</body>
</html>`;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(OFFLINE_HTML, {
          status: 503,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        }),
    ),
  );
});
