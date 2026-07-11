import { notFound } from "next/navigation";
import { WorkspaceRole } from "@prisma/client";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireWorkspaceRole } from "@/features/auth/session";
import { humanConceptStatus } from "@/features/concepts/format";
import {
  approveReviewIndexAction,
  runIngestionAction,
} from "@/features/ingestion/review-actions";
import { isThumbnailPath } from "@/features/ingestion/thumbnail-paths";
import { resolvePageDisplayName } from "@/lib/friendly-page-name";
import { prisma } from "@/lib/prisma";

type DeterministicReport = {
  entryCandidate?: string | null;
  htmlPageCount?: number;
  brokenLinks?: Array<{ from: string; href: string }>;
  orphanPages?: string[];
  generatedReviewIndex?: boolean;
};

type NavigationPlan = {
  entryFile?: string;
  pages?: Array<{ path: string; label: string; description: string; group?: string | null }>;
  warnings?: string[];
  conceptSummary?: string | null;
  theme?: { accentColor?: string | null; tone?: string | null } | null;
};

export default async function IngestionReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ conceptId: string }>;
  searchParams?: Promise<{ error?: string }>;
}) {
  const { conceptId } = await params;
  const query = (await searchParams) ?? {};
  const session = await requireWorkspaceRole([WorkspaceRole.OWNER, WorkspaceRole.ADMIN]);
  const concept = await prisma.concept.findFirst({
    where: {
      id: conceptId,
      workspaceId: session.workspace!.id,
    },
    include: {
      files: { orderBy: { path: "asc" } },
      pages: { orderBy: [{ sortOrder: "asc" }, { path: "asc" }] },
      links: { orderBy: { href: "asc" } },
      aiIngestionRuns: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });

  if (!concept) {
    notFound();
  }

  // "Detected files" reflects what was extracted from the ZIP; generated thumbnail
  // artifacts are stored as ConceptFiles but should not appear as source files.
  const extractedFiles = concept.files.filter((file) => !isThumbnailPath(file.path));
  const latestRun = concept.aiIngestionRuns[0] ?? null;
  const report = (latestRun?.deterministicReport ?? {}) as DeterministicReport;
  const aiPlan = (latestRun?.aiPlan ?? {}) as NavigationPlan;
  const warnings = Array.isArray(latestRun?.warnings) ? (latestRun.warnings as string[]) : [];
  const brokenLinks = report.brokenLinks ?? [];
  const orphanPages = report.orphanPages ?? [];
  const llmError = latestRun?.llmError as { message?: string; code?: string } | null;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Ingestion Review</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{concept.title}</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            <StatusBadge status={humanConceptStatus(concept.status)} />
            <span className="rounded bg-muted px-2 py-1 text-xs font-medium">
              Entry: {concept.entryPage ?? "Not selected"}
            </span>
            {latestRun ? (
              <span className="rounded bg-muted px-2 py-1 text-xs font-medium">
                Run: {latestRun.status}
              </span>
            ) : null}
            {latestRun?.provider ? (
              <span className="rounded bg-muted px-2 py-1 text-xs font-medium">
                AI: {latestRun.provider}
                {latestRun.usedFallback ? " fallback" : ""}
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary">
            <Link href={`/concepts/${concept.id}`}>Concept detail</Link>
          </Button>
          {concept.pages.length > 0 ? (
            <Button asChild variant="secondary">
              <Link href={`/concepts/${concept.id}/review`}>Open review</Link>
            </Button>
          ) : null}
          <form action={runIngestionAction}>
            <input name="conceptId" type="hidden" value={concept.id} />
            <Button type="submit" variant="secondary">
              Run scan again
            </Button>
          </form>
          {concept.status === "NEEDS_REVIEW" ? (
            <form action={approveReviewIndexAction}>
              <input name="conceptId" type="hidden" value={concept.id} />
              <Button type="submit">Approve index</Button>
            </form>
          ) : null}
        </div>
      </header>

      {query.error === "ingestion_failed" ? (
        <div className="rounded border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Ingestion could not complete. The concept was marked failed and the latest run details are shown below.
        </div>
      ) : null}

      <section className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)_360px]">
        <div className="min-w-0 rounded border border-border bg-background shadow-panel">
          <div className="border-b border-border p-4">
            <h2 className="font-semibold">Detected files</h2>
            <p className="text-sm text-muted-foreground">{extractedFiles.length} files extracted</p>
          </div>
          <div className="max-h-[560px] overflow-auto p-4">
            {extractedFiles.length === 0 ? (
              <p className="text-sm text-muted-foreground">No extracted files yet.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {extractedFiles.map((file) => (
                  <li className="rounded border border-border px-3 py-2" key={file.id}>
                    <span className="break-all font-medium">{file.path}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {file.mimeType ?? "unknown"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="min-w-0 rounded border border-border bg-background shadow-panel">
          <div className="border-b border-border p-4">
            <h2 className="font-semibold">Detected HTML pages</h2>
            <p className="text-sm text-muted-foreground">
              Entry candidate: {report.entryCandidate ?? "None"}
            </p>
          </div>
          <div className="divide-y divide-border">
            {concept.pages.map((page) => (
              <div className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_90px]" key={page.id}>
                <div className="min-w-0">
                  <p className="font-medium">{resolvePageDisplayName(page)}</p>
                  <p className="break-all text-sm text-muted-foreground">{page.path}</p>
                  {page.summary ? (
                    <p className="mt-1 text-sm text-muted-foreground">{page.summary}</p>
                  ) : null}
                </div>
                <p className="text-sm text-muted-foreground">{page.isEntry ? "Entry" : "Page"}</p>
              </div>
            ))}
            {concept.pages.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">No pages detected yet.</p>
            ) : null}
          </div>
        </div>

        <aside className="min-w-0 space-y-4">
          <div className="rounded border border-border bg-background p-4 shadow-panel">
            <h2 className="font-semibold">AI navigation plan</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Recommended entry: {aiPlan.entryFile ?? "Pending scan"}
            </p>
            {aiPlan.conceptSummary ? (
              <p className="mt-2 text-sm text-muted-foreground">{aiPlan.conceptSummary}</p>
            ) : null}
            {aiPlan.theme?.accentColor ? (
              <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 rounded-full border border-border"
                  style={{ backgroundColor: aiPlan.theme.accentColor }}
                />
                Theme: {aiPlan.theme.accentColor}
                {aiPlan.theme.tone ? ` · ${aiPlan.theme.tone}` : ""}
              </p>
            ) : null}
            {latestRun?.codexThreadId ? (
              <p className="mt-1 text-xs text-muted-foreground">Codex thread: {latestRun.codexThreadId}</p>
            ) : null}
            {llmError?.message ? (
              <p className="mt-2 rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
                AI fallback: {llmError.message}
              </p>
            ) : null}
            <div className="mt-3 space-y-2">
              {(aiPlan.pages ?? []).slice(0, 8).map((page) => (
                <div className="rounded border border-border p-2" key={page.path}>
                  <p className="text-sm font-medium">{page.label}</p>
                  <p className="text-xs text-muted-foreground">{page.description}</p>
                  {page.group ? (
                    <p className="mt-1 text-xs font-medium text-muted-foreground">Group: {page.group}</p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
          <div className="rounded border border-border bg-background p-4 shadow-panel">
            <h2 className="font-semibold">Warnings</h2>
            <div className="mt-3 space-y-2">
              {warnings.length === 0 ? (
                <p className="text-sm text-muted-foreground">No warnings.</p>
              ) : (
                warnings.map((warning) => (
                  <p className="rounded border border-amber-200 bg-amber-50 p-2 text-sm text-amber-800" key={warning}>
                    {warning}
                  </p>
                ))
              )}
            </div>
          </div>
          <div className="rounded border border-border bg-background p-4 shadow-panel">
            <h2 className="font-semibold">Link graph issues</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Orphan pages: {orphanPages.length}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Broken links: {brokenLinks.length}
            </p>
          </div>
        </aside>
      </section>
    </div>
  );
}
