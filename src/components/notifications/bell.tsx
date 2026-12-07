"use client";

import { BellIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Result } from "@/lib/result";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type NotificationItem = {
  id: string;
  type: string;
  payload: unknown;
  created_at: string;
};

type NotificationBellProps = {
  userId: string;
  markAllRead: () => Promise<Result<{ count: number }>>;
};

const LIMIT = 20;

function dueOn(payload: unknown): string | null {
  if (payload && typeof payload === "object" && "due_on" in payload) {
    const value = (payload as { due_on: unknown }).due_on;
    return typeof value === "string" ? value : null;
  }
  return null;
}

/** Campana de avisos in-app: no leídos del usuario, en vivo por Realtime. */
export function NotificationBell({ userId, markAllRead }: NotificationBellProps) {
  const t = useTranslations("notifications");
  const format = useFormatter();
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [count, setCount] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [pending, startTransition] = useTransition();

  const load = useCallback(async () => {
    setStatus("loading");
    const {
      data,
      count: total,
      error,
    } = await getSupabaseBrowserClient()
      .from("notifications")
      .select("id, type, payload, created_at", { count: "exact" })
      .eq("user_id", userId)
      .eq("channel", "in_app")
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(LIMIT);
    if (error) {
      setStatus("error");
      return;
    }
    setItems(data ?? []);
    setCount(total ?? 0);
    setStatus("ready");
  }, [userId]);

  useEffect(() => {
    void load();
    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (change) => {
          const row = change.new as NotificationItem & { channel?: string };
          if (row.channel && row.channel !== "in_app") return;
          setItems((current) => [row, ...current].slice(0, LIMIT));
          setCount((current) => current + 1);
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, load]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const onMarkAll = () =>
    startTransition(async () => {
      const result = await markAllRead();
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      setItems([]);
      setCount(0);
    });

  return (
    <div ref={rootRef} className="relative">
      <Button
        type="button"
        variant="ghost"
        className="relative h-11 min-w-11 gap-1 px-2"
        aria-label={t("label")}
        title={t("label")}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <BellIcon aria-hidden="true" className="size-5" />
        {count > 0 ? (
          <span className="rounded-full bg-cta px-2 text-xs font-semibold tabular-nums text-cta-foreground">
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </Button>

      {open ? (
        <section
          id={panelId}
          aria-label={t("title")}
          className="absolute right-0 z-50 mt-2 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-md"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-fg">{t("title")}</h2>
            <p className="text-xs text-fg-muted">{t("unread", { count })}</p>
          </div>

          {status === "loading" ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : status === "error" ? (
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-destructive">{t("error")}</p>
              <Button type="button" variant="outline" className="h-11" onClick={() => void load()}>
                {t("retry")}
              </Button>
            </div>
          ) : items.length === 0 ? (
            <p className="text-sm text-fg-muted">{t("empty")}</p>
          ) : (
            <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto">
              {items.map((item) => {
                const due = dueOn(item.payload);
                return (
                  <li key={item.id} className="rounded-lg border border-border p-3">
                    <p className="text-sm font-semibold text-fg">
                      {item.type === "preventive_due"
                        ? t("types.preventive_due")
                        : t("types.other")}
                    </p>
                    {due ? (
                      <p className="text-xs tabular-nums text-fg-muted">
                        {t("dueOn", {
                          date: format.dateTime(new Date(`${due}T00:00:00Z`), {
                            dateStyle: "medium",
                            timeZone: "UTC",
                          }),
                        })}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}

          <Button
            type="button"
            variant="outline"
            className="h-11"
            disabled={pending || count === 0}
            onClick={onMarkAll}
          >
            {t("markAllRead")}
          </Button>
        </section>
      ) : null}
    </div>
  );
}
