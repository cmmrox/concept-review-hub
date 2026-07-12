import Link from "next/link";
import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { humanConceptStatus } from "@/features/concepts/format";
import { DeleteConceptForm } from "@/features/concepts/delete-concept-form";
import { PageManager } from "@/features/concepts/page-manager";
import { listManagementPages } from "@/features/concepts/page-review-policy";
import { requireSession } from "@/features/auth/session";
import {
  createShareLinkAction,
  revokeShareLinkAction,
} from "@/features/sharing/actions";
import { uploadConceptVersionAction } from "@/features/versions/actions";
import { resolvePageDisplayName } from "@/lib/friendly-page-name";
import { prisma } from "@/lib/prisma";

export default async function ConceptDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ conceptId: string }>;
  searchParams: Promise<{ error?: string; shareToken?: string; revoked?: string; versionId?: string }>;
}) {
  const { conceptId } = await params;
  const { error, revoked, shareToken, versionId } = await searchParams;
  const session = await requireSession();
  const concept = await prisma.concept.findFirst({
    where: {
      id: conceptId,
      workspaceId: session.workspace!.id,
    },
    include: {
      versions: { orderBy: { versionNumber: "desc" } },
      aiIngestionRuns: { orderBy: { createdAt: "desc" }, take: 1 },
      shareLinks: { orderBy: { createdAt: "desc" }, take: 8 },
    },
  });

  if (!concept) {
    notFound();
  }

  const canExport = session.membership?.role === "OWNER" || session.membership?.role === "ADMIN";
  const currentVersion = concept.versions.find((version) => version.isCurrent) ?? concept.versions[0] ?? null;
  const selectedVersion =
    concept.versions.find((version) => version.id === versionId) ?? currentVersion;
  const pages = selectedVersion
    ? await listManagementPages(concept.id, selectedVersion.id)
    : [];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Concept Detail</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{concept.title}</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            <StatusBadge status={humanConceptStatus(concept.status)} />
            <span className="rounded bg-muted px-2 py-1 text-xs font-medium">
              Entry: {selectedVersion?.entryPage ?? "Pending ingestion"}
            </span>
            <span className="rounded bg-muted px-2 py-1 text-xs font-medium">
              {selectedVersion?.label ?? "Version pending"}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary">
            <Link href={`/concepts/${concept.id}/ingestion`}>Ingestion review</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href={`/concepts/${concept.id}/review`}>Open review</Link>
          </Button>
          {canExport ? (
            <Button asChild>
              <Link href="/exports">Export JSON</Link>
            </Button>
          ) : null}
        </div>
      </header>
      {error ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error === "delete-confirmation"
            ? "The confirmation did not match the concept name. The concept was not deleted."
            : error}
        </p>
      ) : null}
      <section className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="rounded border border-border bg-background shadow-panel">
          {selectedVersion ? (
            <PageManager
              canManage={canExport}
              conceptId={concept.id}
              initialPages={pages.map((page) => ({
                id: page.id,
                path: page.path,
                displayName: resolvePageDisplayName(page),
                isReviewEnabled: page.isReviewEnabled,
                commentCount: page._count.comments,
              }))}
              initialRevision={selectedVersion.pageConfigRevision}
              key={selectedVersion.id}
              selectedVersionId={selectedVersion.id}
              versions={concept.versions.map((version) => ({
                id: version.id,
                label: version.label ?? `Version ${version.versionNumber}`,
                isCurrent: version.isCurrent,
              }))}
            />
          ) : (
            <div className="p-6 text-sm text-muted-foreground">Upload a version to manage its pages.</div>
          )}
        </div>
        <aside className="space-y-4">
          <div className="rounded border border-border bg-background p-4 shadow-panel">
            <h2 className="font-semibold">AI warnings</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {concept.aiIngestionRuns[0]
                ? `Latest ingestion status: ${concept.aiIngestionRuns[0].status}`
                : "Ingestion has not started yet."}
            </p>
          </div>
          <div className="rounded border border-border bg-background p-4 shadow-panel">
            <h2 className="font-semibold">Versions</h2>
            <div className="mt-3 space-y-2">
              {concept.versions.length === 0 ? (
                <p className="text-sm text-muted-foreground">Version records appear after upload.</p>
              ) : (
                concept.versions.map((version) => (
                  <div className="rounded border border-border p-3" key={version.id}>
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium">
                          {version.label ?? `Version ${version.versionNumber}`}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {version.status} · {version.pageCount} pages
                        </p>
                      </div>
                      <Button asChild size="sm" variant={version.isCurrent ? "primary" : "secondary"}>
                        <Link href={`/concepts/${concept.id}/review?versionId=${version.id}`}>
                          {version.isCurrent ? "Current" : "Open"}
                        </Link>
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
            {canExport ? (
              <form action={uploadConceptVersionAction} className="mt-4 space-y-3">
                <input name="conceptId" type="hidden" value={concept.id} />
                <label className="block text-sm font-medium" htmlFor="versionZipFile">
                  Upload new version ZIP
                </label>
                <input
                  accept=".zip,application/zip,application/x-zip-compressed"
                  className="focus-ring w-full rounded border border-border bg-background px-3 py-2 text-sm"
                  id="versionZipFile"
                  name="zipFile"
                  required
                  type="file"
                />
                <Button className="w-full" type="submit" variant="secondary">
                  Upload new version
                </Button>
              </form>
            ) : null}
          </div>
          <div className="rounded border border-border bg-background p-4 shadow-panel">
            <h2 className="font-semibold">Share link</h2>
            {shareToken ? (
              <div className="mt-3 rounded border border-primary/30 bg-primary/10 p-3">
                <p className="text-xs font-medium text-primary">New share URL</p>
                <p className="mt-1 break-all text-sm">{`/share/${shareToken}`}</p>
              </div>
            ) : null}
            {revoked ? (
              <p className="mt-3 rounded border border-border bg-muted p-2 text-sm">
                Share link revoked.
              </p>
            ) : null}
            {canExport ? (
              <form action={createShareLinkAction} className="mt-4 space-y-3">
                <input name="conceptId" type="hidden" value={concept.id} />
                <label className="block text-sm font-medium" htmlFor="permission">
                  Permission
                </label>
                <select
                  className="focus-ring h-10 w-full rounded border border-border bg-background px-3 text-sm"
                  id="permission"
                  name="permission"
                >
                  <option value="VIEW_ONLY">View only</option>
                  <option value="COMMENT">Can comment</option>
                </select>
                <label className="block text-sm font-medium" htmlFor="expiresInDays">
                  Expires in days
                </label>
                <input
                  className="focus-ring h-10 w-full rounded border border-border bg-background px-3 text-sm"
                  defaultValue="14"
                  id="expiresInDays"
                  max="365"
                  min="0"
                  name="expiresInDays"
                  type="number"
                />
                <label className="block text-sm font-medium" htmlFor="share-password">
                  Password
                </label>
                <input
                  className="focus-ring h-10 w-full rounded border border-border bg-background px-3 text-sm"
                  id="share-password"
                  name="password"
                  placeholder="Optional"
                  type="password"
                />
                <label className="flex items-center gap-2 text-sm">
                  <input defaultChecked name="hideInternalComments" type="checkbox" />
                  Hide internal comments
                </label>
                <Button className="w-full" type="submit">
                  Create share link
                </Button>
              </form>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                Only owners and admins can create share links.
              </p>
            )}
            <div className="mt-5 space-y-2">
              {concept.shareLinks.length === 0 ? (
                <p className="text-sm text-muted-foreground">No share links created yet.</p>
              ) : (
                concept.shareLinks.map((shareLink) => (
                  <div className="rounded border border-border p-3" key={shareLink.id}>
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium">
                          {shareLink.permission === "COMMENT" ? "Can comment" : "View only"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {shareLink.revokedAt
                            ? "Revoked"
                            : shareLink.expiresAt
                              ? `Expires ${shareLink.expiresAt.toLocaleDateString()}`
                              : "No expiry"}
                        </p>
                      </div>
                      {!shareLink.revokedAt && canExport ? (
                        <form action={revokeShareLinkAction}>
                          <input name="conceptId" type="hidden" value={concept.id} />
                          <input name="shareLinkId" type="hidden" value={shareLink.id} />
                          <Button size="sm" type="submit" variant="secondary">
                            Revoke
                          </Button>
                        </form>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
          {canExport ? (
            <div className="rounded border border-red-300 bg-red-50 p-4 shadow-panel">
              <h2 className="font-semibold text-red-900">Danger zone</h2>
              <p className="mt-2 text-sm text-red-800">
                Permanently deletes every version, file, page, comment, attachment, share link,
                notification, and generated export belonging to this concept. This cannot be undone.
              </p>
              <DeleteConceptForm conceptId={concept.id} conceptTitle={concept.title} />
            </div>
          ) : null}
        </aside>
      </section>
    </div>
  );
}
