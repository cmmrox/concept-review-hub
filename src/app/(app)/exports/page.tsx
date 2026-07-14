import Link from "next/link";

import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireWorkspaceRole } from "@/features/auth/session";
import { generateExportAction } from "@/features/export/actions";
import { exportSchemaVersion } from "@/features/export/builder";
import { prisma } from "@/lib/prisma";

type ExportSummary = {
  conceptCount?: number;
  pageCount?: number;
  commentCount?: number;
  options?: Record<string, boolean>;
  error?: string;
};

export default async function ExportsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; exportId?: string }>;
}) {
  const { error, exportId } = await searchParams;
  const session = await requireWorkspaceRole(["OWNER", "ADMIN"]);
  const [concepts, exports] = await Promise.all([
    prisma.concept.findMany({
      where: { workspaceId: session.workspace!.id },
      orderBy: [{ lastActivityAt: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        title: true,
        status: true,
        pageCount: true,
        commentCount: true,
      },
      take: 50,
    }),
    prisma.exportRecord.findMany({
      where: { workspaceId: session.workspace!.id },
      include: {
        concept: { select: { title: true } },
        createdBy: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  const selectedExport = exports.find((record) => record.id === exportId) ?? exports[0] ?? null;
  const selectedSummary = (selectedExport?.summary ?? {}) as ExportSummary;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm text-muted-foreground">Export JSON</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Claude-ready feedback package</h1>
      </header>
      {error ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <section className="min-w-0 rounded border border-border bg-background p-4 shadow-panel sm:p-6">
          <h2 className="font-semibold">Generate export</h2>
          {concepts.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              Upload and ingest a concept before creating an export.
            </p>
          ) : (
            <form action={generateExportAction} className="mt-5 space-y-5">
              <div>
                <label className="block text-sm font-medium" htmlFor="conceptId">
                  Concept
                </label>
                <select
                  className="focus-ring mt-2 h-10 w-full rounded border border-border bg-background px-3 text-sm"
                  id="conceptId"
                  name="conceptId"
                >
                  {concepts.map((concept) => (
                    <option key={concept.id} value={concept.id}>
                      {concept.title} · {concept.status} · {concept.pageCount} pages ·{" "}
                      {concept.commentCount} comments
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {[
                  ["includeLinks", "Links and broken-link graph"],
                  ["includeAttachments", "Attachment metadata"],
                  ["includeIngestion", "AI ingestion reports"],
                  ["includeShareLinks", "Share-link metadata"],
                ].map(([name, label]) => (
                  <label className="flex items-center gap-2 rounded border border-border p-3" key={name}>
                    <input defaultChecked name={name} type="checkbox" />
                    <span className="text-sm font-medium">{label}</span>
                  </label>
                ))}
              </div>
              <SubmitButton pendingLabel="Generating export…">Generate export</SubmitButton>
            </form>
          )}
        </section>

        <aside className="min-w-0 rounded border border-border bg-slate-950 p-5 text-slate-100 shadow-panel">
          <h2 className="font-semibold">JSON preview</h2>
          <pre className="mt-4 max-h-[420px] overflow-auto text-xs leading-6 text-slate-300">
            {JSON.stringify(
              {
                schemaVersion: exportSchemaVersion,
                generatedAt: "ISO-8601 timestamp",
                instructionsForClaude:
                  "Use this package to review prototype structure and feedback.",
                exportScope: { type: "concept", conceptId: "..." },
                options: {
                  includeLinks: true,
                  includeAttachments: true,
                  includeIngestion: true,
                  includeShareLinks: true,
                },
                concepts: [
                  {
                    id: "...",
                    title: "Concept title",
                    pages: [],
                    links: [],
                    comments: [],
                    shareLinks: [],
                    ingestion: [],
                  },
                ],
              },
              null,
              2,
            )}
          </pre>
        </aside>
      </div>

      <section className="rounded border border-border bg-background shadow-panel">
        <div className="border-b border-border p-4">
          <h2 className="font-semibold">Previous exports</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Completed exports are stored locally and downloaded through an authenticated route.
          </p>
        </div>
        {exports.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No export records yet.</p>
        ) : (
          <div className="divide-y divide-border">
            {exports.map((record) => {
              const summary = (record.summary ?? {}) as ExportSummary;
              return (
                <article className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_160px_160px]" key={record.id}>
                  <div className="min-w-0">
                    <p className="font-medium">{record.concept?.title ?? "Workspace export"}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {record.status} · schema {record.schemaVersion} ·{" "}
                      {record.createdBy?.name ?? record.createdBy?.email ?? "Unknown user"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {summary.error
                        ? `Error: ${summary.error}`
                        : `${summary.pageCount ?? 0} pages · ${summary.commentCount ?? 0} comments`}
                    </p>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {record.completedAt
                      ? record.completedAt.toLocaleString()
                      : record.createdAt.toLocaleString()}
                  </p>
                  {record.status === "COMPLETED" ? (
                    <Button asChild size="sm">
                      <Link href={`/api/exports/${record.id}/download`}>Download JSON</Link>
                    </Button>
                  ) : (
                    <span className="rounded bg-muted px-2 py-1 text-center text-xs font-medium">
                      {record.status}
                    </span>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
      {selectedExport ? (
        <section className="rounded border border-border bg-background p-4 shadow-panel">
          <h2 className="font-semibold">Selected export summary</h2>
          <pre className="mt-3 overflow-auto rounded bg-muted p-3 text-xs leading-6">
            {JSON.stringify(
              {
                id: selectedExport.id,
                status: selectedExport.status,
                schemaVersion: selectedExport.schemaVersion,
                storageKey: selectedExport.storageKey,
                summary: selectedSummary,
              },
              null,
              2,
            )}
          </pre>
        </section>
      ) : null}
    </div>
  );
}
