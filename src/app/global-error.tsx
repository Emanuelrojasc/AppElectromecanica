"use client";

import "./globals.css";

// Reemplaza el layout raíz cuando este falla: sin proveedor de idioma ni de tema, por eso va en español y con los
// tokens del tema claro que trae globals.css.

/** Solo el digest (identificador del log del servidor); nunca el mensaje técnico del error. */
function digestOf(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("digest" in error)) return undefined;
  return typeof error.digest === "string" && error.digest ? error.digest : undefined;
}

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = digestOf(error);

  return (
    <html lang="es">
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        <title>Algo salió mal · My Maintenance Intelligence</title>
        <main
          id="main"
          className="mx-auto flex min-h-dvh max-w-prose flex-col justify-center gap-3 px-4 py-12"
        >
          <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">ERROR</p>
          <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">
            Algo salió mal.
          </h1>
          <p className="text-base text-fg-muted">
            Intente de nuevo. Si el problema continúa, contacte a su administrador.
          </p>
          {digest && (
            <p className="text-sm text-fg-muted">
              Código de referencia: <span className="font-mono tabular-nums">{digest}</span>
            </p>
          )}
          <button
            type="button"
            onClick={() => retry()}
            className="h-11 self-start rounded-lg bg-cta px-4 font-semibold text-cta-foreground"
          >
            Reintentar
          </button>
        </main>
      </body>
    </html>
  );
}
