import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

export default function SettingsLoading() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="space-y-2">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-3 rounded border border-border bg-background p-4 shadow-panel">
          <Skeleton className="h-5 w-32" />
          {Array.from({ length: 4 }).map((_, index) => (
            <div className="flex items-center justify-between gap-4 border-b border-border py-3 last:border-0" key={index}>
              <div className="space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-24" />
              </div>
              <Skeleton className="h-9 w-40" />
            </div>
          ))}
        </div>
        <aside className="space-y-4">
          {Array.from({ length: 2 }).map((_, index) => (
            <div className="space-y-3 rounded border border-border bg-background p-4 shadow-panel" key={index}>
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
        </aside>
      </div>
      <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Spinner size="sm" />
        Loading settings…
      </div>
    </div>
  );
}
