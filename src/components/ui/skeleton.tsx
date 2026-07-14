import { cn } from "@/lib/cn";

/**
 * Placeholder block that pulses while route/server content is loading. Used by
 * `loading.tsx` segment fallbacks to preserve layout and signal progress.
 */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded bg-muted", className)}
    />
  );
}
