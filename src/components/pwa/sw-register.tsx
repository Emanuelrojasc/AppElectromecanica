"use client";

import { useEffect } from "react";

// Registra /sw.js. Se registra también en `next dev`: el service worker no guarda nada en caché
// (solo red y una página "Sin conexión"), así que no puede servir navegaciones viejas. No lee
// variables de entorno: solo src/lib/env.ts puede hacerlo (gate del paso 11).
export function SwRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Sin service worker la app funciona igual; no se interrumpe al usuario.
    });
  }, []);

  return null;
}
