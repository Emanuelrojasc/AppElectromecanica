import { cn } from "@/lib/utils";

type WordmarkProps = {
  orientation?: "horizontal" | "vertical";
  className?: string;
};

// Texto vivo (nunca imagen): "MY MAINTENANCE" sobre "INTELLIGENCE".
export function Wordmark({ orientation = "horizontal", className }: WordmarkProps) {
  const vertical = orientation === "vertical";
  return (
    <span
      className={cn(
        "inline-flex flex-col leading-none",
        vertical ? "items-center gap-2" : "items-start gap-1",
        className,
      )}
    >
      <span
        className={cn(
          "font-extrabold tracking-[-0.01em] text-fg",
          vertical ? "text-2xl" : "text-base",
        )}
      >
        MY MAINTENANCE
      </span>
      <span
        className={cn(
          "font-semibold tracking-[0.34em] text-accent",
          vertical ? "text-sm" : "text-[0.625rem]",
        )}
      >
        INTELLIGENCE
      </span>
    </span>
  );
}
