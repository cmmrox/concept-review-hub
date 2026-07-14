import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

export default function UploadLoading() {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]" aria-busy="true">
      <div className="space-y-6 rounded border border-border bg-background p-6 shadow-panel">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-7 w-72" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-40 w-full" />
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner size="sm" />
          Loading…
        </div>
      </div>
      <aside className="space-y-3 rounded border border-border bg-background p-5 shadow-panel">
        <Skeleton className="h-5 w-40" />
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton className="h-4 w-full" key={index} />
        ))}
      </aside>
    </div>
  );
}
