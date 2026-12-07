import { LogOutIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Wordmark } from "@/components/brand/wordmark";
import { NotificationBell } from "@/components/notifications/bell";
import { BottomNav } from "@/components/shell/bottom-nav";
import { Sidebar } from "@/components/shell/sidebar";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { requireInternal } from "@/lib/auth/guards";
import { markAllRead } from "@/server/preventive/actions";

// Shell del área interna: solo usuarios internos con sesión válida.
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const ctx = await requireInternal();
  const t = await getTranslations("shell");
  const displayName = ctx.profile.full_name || ctx.profile.email;

  return (
    <div className="flex min-h-dvh">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-4 border-b border-border bg-surface px-4 lg:px-8">
          <Wordmark orientation="horizontal" />
          <div className="flex min-w-0 items-center gap-2">
            <span className="hidden max-w-48 truncate text-sm font-medium text-fg sm:inline">
              {displayName}
            </span>
            <NotificationBell userId={ctx.profile.id} markAllRead={markAllRead} />
            <ThemeToggle />
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                aria-label={t("logout")}
                title={t("logout")}
                className="inline-flex size-11 items-center justify-center rounded-lg text-fg-muted transition-colors duration-150 hover:bg-background hover:text-fg"
              >
                <LogOutIcon aria-hidden="true" className="size-5" />
              </button>
            </form>
          </div>
        </header>
        <main
          id="main"
          className="mx-auto w-full max-w-[1200px] flex-1 px-4 pt-6 pb-24 lg:px-8 lg:pb-8"
        >
          {children}
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
