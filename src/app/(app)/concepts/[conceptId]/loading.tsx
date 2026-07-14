import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

export default function ConceptDetailLoading() {
  return (
    <div className="space-y-6" aria-busy="true">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-3">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-7 w-64" />
          <div className="flex gap-2">
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-6 w-24" />
          </div>
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-9 w-24" />
        </div>
      </header>
      <section className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="rounded border border-border bg-background p-6 shadow-panel">
          <Skeleton className="h-[420px] w-full" />
        </div>
        <aside className="space-y-4">
          {Array.from({ length: 3 }).map((_, index) => (
            <div className="space-y-3 rounded border border-border bg-background p-4 shadow-panel" key={index}>
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ))}
        </aside>
      </section>
      <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Spinner size="sm" />
        Loading concept…
      </div>
    </div>
  );
}
