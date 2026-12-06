"use client";

import {
  CalendarDaysIcon,
  ClipboardListIcon,
  FileTextIcon,
  LayoutDashboardIcon,
  type LucideIcon,
  SettingsIcon,
  UsersIcon,
  ZapIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";

type Item = {
  href: string;
  key: "dashboard" | "clients" | "equipment" | "orders" | "calendar" | "quotes" | "settings";
  icon: LucideIcon;
};

const ITEMS: Item[] = [
  { href: "/dashboard", key: "dashboard", icon: LayoutDashboardIcon },
  { href: "/clients", key: "clients", icon: UsersIcon },
  { href: "/equipment", key: "equipment", icon: ZapIcon },
  { href: "/orders", key: "orders", icon: ClipboardListIcon },
  { href: "/calendar", key: "calendar", icon: CalendarDaysIcon },
  { href: "/quotes", key: "quotes", icon: FileTextIcon },
  { href: "/settings", key: "settings", icon: SettingsIcon },
];

// Navegación de escritorio (≥ 1024 px): fondo Navy profundo y logo blanco.
export function Sidebar() {
  const t = useTranslations();
  const pathname = usePathname();

  return (
    <aside className="hidden w-64 shrink-0 flex-col bg-sidebar-deep text-sidebar-foreground lg:flex">
      <div className="flex h-16 items-center gap-3 px-6">
        <Logo variant="light-on-dark" size={32} />
        <span className="text-sm font-extrabold tracking-[-0.01em]">MMI</span>
      </div>
      <nav aria-label={t("shell.navPrincipal")} className="flex-1 px-3 py-4">
        <ul className="flex flex-col gap-1">
          {ITEMS.map(({ href, key, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-150",
                    active
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "hover:bg-sidebar-accent/60",
                  )}
                >
                  <Icon aria-hidden="true" className="size-5" />
                  {t(`nav.${key}`)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
