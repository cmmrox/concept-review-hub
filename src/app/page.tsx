import Link from "next/link";
import { ArrowRight, MessageSquareText, UploadCloud } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-surface px-6 py-10">
      <section className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-6xl items-center">
        <div className="grid w-full gap-10 lg:grid-cols-[1fr_420px] lg:items-center">
          <div>
            <p className="text-sm font-medium text-primary">Concept Review Hub</p>
            <h1 className="mt-4 max-w-3xl text-5xl font-semibold tracking-tight text-foreground">
              Review raw HTML prototype folders with visual, structured feedback.
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-muted-foreground">
              Upload concept ZIPs, generate safe review indexes, pin comments to pages
              or screen areas, share one concept externally, and export feedback as
              Claude-ready JSON.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild>
                <Link href="/concepts">
                  Open workspace
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="secondary">
                <Link href="/login">Log in</Link>
              </Button>
            </div>
          </div>
          <div className="rounded border border-border bg-background p-5 shadow-panel">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div>
                <p className="text-sm font-semibold">Production build plan</p>
                <p className="text-xs text-muted-foreground">Stage 0 initialized</p>
              </div>
              <span className="rounded bg-muted px-2 py-1 text-xs font-medium">Docker ready</span>
            </div>
            <div className="mt-5 space-y-3">
              {[
                ["Upload ZIP", "Validate, extract, scan, and ingest", UploadCloud],
                ["Review", "Iframe preview with annotation overlay", MessageSquareText],
                ["Export", "Versioned JSON with comments and attachments", ArrowRight],
              ].map(([title, detail, Icon]) => (
                <div key={title as string} className="flex gap-3 rounded border border-border p-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded bg-muted text-primary">
                    <Icon aria-hidden="true" className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">{title as string}</p>
                    <p className="text-xs text-muted-foreground">{detail as string}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
