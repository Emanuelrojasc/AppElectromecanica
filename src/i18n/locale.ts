export const locales = ["es", "en"] as const;

export type Locale = (typeof locales)[number];

// Español es el idioma por defecto: solo "en" exacto cambia a inglés.
export function resolveLocale(value: string | undefined): Locale {
  return value === "en" ? "en" : "es";
}

// Textos propios de una funcionalidad: el tipo obliga a que `en` tenga las mismas claves que `es`.
export function defineCopy<T>(copy: { es: T; en: T }): { es: T; en: T } {
  return copy;
}
