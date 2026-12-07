import { LogOutIcon } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Wordmark } from "@/components/brand/wordmark";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireClient } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const copy = defineCopy({
  es: { nav: "Portal del cliente", home: "Inicio", reportFault: "Reportar falla" },
  en: { nav: "Client portal", home: "Home", reportFault: "Report a fault" },
});

// Shell del portal: solo usuarios del cliente con portal.view.
export default async function PortalLayout({ children }: LayoutProps<"/">) {
  const ctx = await requireClient("portal.view");
  const c = copy[resolveLocale(await getLocale())];
  const t = await getTranslations("shell");

  const supabase = await createSupabaseServerClient();
  const { data: client } = ctx.profile.client_id
    ? await supabase
        .from("clients")
        .select("trade_name")
        .eq("id", ctx.profile.client_id)
        .maybeSingle()
    : { data: null };
  const linkClass =
    "inline-flex h-11 items-center rounded-lg px-4 text-sm font-semibold text-fg-muted transition-colors duration-150 hover:bg-background hover:text-fg";

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between gap-4 px-4 lg:px-8">
          <Wordmark orientation="horizontal" />
          <div className="flex min-w-0 items-center gap-2">
            <span className="hidden max-w-48 truncate text-sm font-medium text-fg sm:inline">
              {client?.trade_name ?? ctx.profile.full_name}
            </span>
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
        </div>
        <nav
          aria-label={c.nav}
          className="mx-auto flex w-full max-w-[1200px] gap-2 px-4 pb-2 lg:px-8"
        >
          <Link href="/portal" className={linkClass}>
            {c.home}
          </Link>
          <Link href="/portal/faults/new" className={linkClass}>
            {c.reportFault}
          </Link>
        </nav>
      </header>
      <main id="main" className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 lg:px-8">
        {children}
      </main>
    </div>
  );
}
