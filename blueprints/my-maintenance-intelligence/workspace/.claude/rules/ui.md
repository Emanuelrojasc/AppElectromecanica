---
description: Páginas, componentes, textos y sistema de diseño
paths:
  - "src/app/**/*.tsx"
  - "src/components/**"
  - "messages/**"
---

# Interfaz

- Server Components por defecto; `"use client"` solo en la hoja que necesita estado, efectos o eventos.
- Solo las clases que genera el `@theme` de `src/app/globals.css` a partir de los tokens de §7; ningún hex suelto en componentes.
- Manrope por la variable `--font-manrope`; radio `rounded-lg` (8 px); espaciado de la escala 4/8/12/16/24/32/48/64.
- Patrón de sección: eyebrow en MAYÚSCULAS → titular corto que termina en punto → texto de apoyo en el token `--fg-muted`.
- Un `h1` por página. Toda entrada con `<Label>` asociado; errores como texto bajo el campo con `aria-invalid` y `aria-describedby`.
- Estado nunca solo por color: semáforos y estados llevan texto ("Rojo – reemplazo recomendado", "Vencido").
- App del técnico y navegación móvil: objetivos táctiles ≥ 44 × 44 px; sin scroll horizontal a 375 px.
- Respete `prefers-reduced-motion`; animaciones de 150–200 ms solo con transform y opacity.
- Todo texto visible existe en `messages/catalog.json` en `es` y `en` con las mismas claves; español de Costa Rica con "usted", frases cortas, sin emojis.
- Logo: `public/brand/simbolo.png` (claro) y `simbolo-blanco.png` (oscuro), con `alt="My Maintenance Intelligence"`, nunca recoloreado.
- Cada lista tiene estado vacío, de carga (`Skeleton`) y de error con acción para reintentar.
- `src/components/ui/**` es de shadcn: ajuste tokens, no reescriba la lógica.
