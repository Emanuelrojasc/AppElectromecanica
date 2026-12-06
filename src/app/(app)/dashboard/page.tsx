import { getLocale } from "next-intl/server";
import { defineCopy, resolveLocale } from "@/i18n/locale";

const copy = defineCopy({
  es: {
    eyebrow: "PANEL",
    title: "Resumen.",
    lead: "Aquí verá el estado de las órdenes, los preventivos y los equipos de su organización.",
  },
  en: {
    eyebrow: "DASHBOARD",
    title: "Overview.",
    lead: "Here you will see the status of your organization's orders, preventives and equipment.",
  },
});

export default async function DashboardPage() {
  const t = copy[resolveLocale(await getLocale())];

  return (
    <section className="flex flex-col gap-3">
      <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{t.eyebrow}</p>
      <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{t.title}</h1>
      <p className="max-w-prose text-base text-fg-muted">{t.lead}</p>
    </section>
  );
}
