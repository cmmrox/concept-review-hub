import { Loader2 } from "lucide-react";

import { cn } from "@/lib/cn";

const sizes = {
  sm: "h-4 w-4",
  md: "h-5 w-5",
  lg: "h-8 w-8",
};

/**
 * Accessible loading indicator. Renders a spinning icon and a visually hidden
 * label so screen readers announce the busy state. Honors the user's
 * reduced-motion preference (see `.animate-spin` override in globals.css).
 */
export function Spinner({
  className,
  label = "Loading…",
  size = "md",
}: {
  className?: string;
  label?: string;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <span className="inline-flex items-center justify-center" role="status">
      <Loader2 aria-hidden="true" className={cn("animate-spin", sizes[size], className)} />
      <span className="sr-only">{label}</span>
    </span>
  );
}
