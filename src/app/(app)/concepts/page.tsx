import Link from "next/link";

import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { humanConceptStatus, parseConceptStatusFilter } from "@/features/concepts/format";
import { listWorkspaceConcepts } from "@/features/concepts/queries";
import { requireSession } from "@/features/auth/session";

const filters = [
  { label: "All", value: "ALL" },
  { label: "Processing", value: "PROCESSING" },
  { label: "Ready", value: "READY" },
  { label: "Needs review", value: "NEEDS_REVIEW" },
  { label: "Failed", value: "FAILED" },
];

export default async function ConceptsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; error?: string; deleted?: string }>;
}) {
  const session = await requireSession();
  const canUpload = session.membership?.role === "OWNER" || session.membership?.role === "ADMIN";
  const params = await searchParams;
  const status = parseConceptStatusFilter(params.status);
  const concepts = await listWorkspaceConcepts({
    workspaceId: session.workspace!.id,
    query: params.q,
    status,
  });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Concept Library</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            All uploaded HTML prototype folders ready for review.
          </p>
        </div>
        {canUpload ? (
          <Button asChild>
            <Link href="/concepts/upload">Upload ZIP</Link>
          </Button>
        ) : null}
      </header>
      <section className="rounded border border-border bg-background shadow-panel">
        <div className="border-b border-border p-4">
          {params.deleted ? (
            <p className="mb-3 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              {params.deleted} and all of its data were permanently deleted.
            </p>
          ) : null}
          {params.error === "forbidden" ? (
            <p className="mb-3 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              You do not have permission to access that workspace area.
            </p>
          ) : null}
          <form className="flex flex-wrap items-center gap-2">
            <input
              aria-label="Search concepts"
              className="h-9 min-w-64 rounded border border-border px-3 text-sm"
              defaultValue={params.q}
              name="q"
              placeholder="Search concepts"
              type="search"
            />
            <Button size="sm" type="submit" variant="secondary">
              Search
            </Button>
          </form>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {filters.map((filter) => (
              <Link
                className={`focus-ring rounded border border-border px-3 py-1.5 text-sm font-medium ${
                  status === filter.value
                    ? "bg-primary text-primary-foreground"
                    : "bg-surface text-muted-foreground hover:text-foreground"
                }`}
                href={filter.value === "ALL" ? "/concepts" : `/concepts?status=${filter.value}`}
                key={filter.value}
              >
                {filter.label}
              </Link>
            ))}
          </div>
        </div>
        {concepts.length === 0 ? (
          <div className="p-8 text-center">
            <h2 className="font-semibold">No concepts yet</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Upload an HTML prototype ZIP to start review.
            </p>
            {canUpload ? (
              <Button asChild className="mt-5">
                <Link href="/concepts/upload">Upload ZIP</Link>
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="divide-y divide-border">
            {concepts.map((concept) => (
              <Link
                className="grid gap-4 p-4 transition hover:bg-surface md:grid-cols-[1fr_110px_120px_120px_120px]"
                href={`/concepts/${concept.id}`}
                key={concept.id}
              >
                <div>
                  <p className="font-medium">{concept.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {concept.entryPage ?? concept.originalZipKey ?? "Entry page pending"}
                  </p>
                </div>
                <StatusBadge status={humanConceptStatus(concept.status)} />
                <p className="text-sm text-muted-foreground">{concept.pageCount} pages</p>
                <p className="text-sm text-muted-foreground">{concept.commentCount} comments</p>
                <p className="text-sm text-muted-foreground">
                  {concept.lastActivityAt
                    ? concept.lastActivityAt.toLocaleDateString()
                    : concept.createdAt.toLocaleDateString()}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
