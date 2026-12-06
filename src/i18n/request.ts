import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import catalog from "../../messages/catalog.json";
import { resolveLocale } from "./locale";

// Sin prefijo de idioma en la URL: el idioma sale de la cookie NEXT_LOCALE (español por defecto).
export default getRequestConfig(async () => {
  const store = await cookies();
  const locale = resolveLocale(store.get("NEXT_LOCALE")?.value);
  return {
    locale,
    messages: catalog[locale],
    timeZone: "America/Costa_Rica",
  };
});
