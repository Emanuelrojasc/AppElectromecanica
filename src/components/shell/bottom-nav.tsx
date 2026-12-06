"use client";

import {
  ClipboardListIcon,
  HardHatIcon,
  LayoutDashboardIcon,
  type LucideIcon,
  SettingsIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

type Item = {
  href: string;
  key: "dashboard" | "orders" | "tech" | "settings";
  icon: LucideIcon;
};

const ITEMS: Item[] = [
  { href: "/dashboard", key: "dashboard", icon: LayoutDashboardIcon },
  { href: "/orders", key: "orders", icon: ClipboardListIcon },
  { href: "/tech", key: "tech", icon: HardHatIcon },
  { href: "/settings", key: "settings", icon: SettingsIcon },
];

// Navegación móvil (< 1024 px), fija abajo; cada destino ocupa al menos 44 × 44 px.
export function BottomNav() {
  const t = useTranslations();
  const pathname = usePathname();

  return (
    <nav
      aria-label={t("shell.navInferior")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="grid grid-cols-4">
        {ITEMS.map(({ href, key, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 min-w-11 flex-col items-center justify-center gap-1 px-1 text-xs font-medium",
                  active ? "text-fg" : "text-fg-muted",
                )}
              >
                <Icon aria-hidden="true" className={cn("size-5", active && "text-accent")} />
                {t(`nav.${key}`)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
