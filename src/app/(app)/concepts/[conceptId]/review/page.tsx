import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageSquareReply } from "lucide-react";

import { ActivityRefresh } from "@/components/app-shell/activity-refresh";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireSession } from "@/features/auth/session";
import { listEnabledReviewPages, selectEffectiveReviewPage } from "@/features/concepts/page-review-policy";
import { createReplyAction, updateCommentStatusAction } from "@/features/review/actions";
import { ReviewPinForm } from "@/features/review/review-pin-form";
import { resolvePageDisplayName } from "@/lib/friendly-page-name";
import { prisma } from "@/lib/prisma";

function pageDisplayLabel(page: { path: string; title: string | null; displayName: string | null }) {
  return resolvePageDisplayName(page);
}

export default async function ReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ conceptId: string }>;
  searchParams: Promise<{ error?: string; pageId?: string; versionId?: string }>;
}) {
  const { conceptId } = await params;
  const { error, pageId, versionId } = await searchParams;
  const session = await requireSession();

  const concept = await prisma.concept.findFirst({
    where: {
      id: conceptId,
      workspaceId: session.workspace!.id,
    },
    include: {
      versions: { orderBy: { versionNumber: "desc" } },
    },
  });

  if (!concept) {
    notFound();
  }

  const selectedVersion =
    concept.versions.find((version) => version.id === versionId) ??
    concept.versions.find((version) => version.isCurrent) ??
    concept.versions[0];

  const pages = selectedVersion
    ? await listEnabledReviewPages(concept.id, selectedVersion.id)
    : [];

  const selectedPage = selectEffectiveReviewPage(pages, pageId, selectedVersion?.entryPage);
  const requestedPageUnavailable = Boolean(pageId && selectedPage && selectedPage.id !== pageId);

  if (!selectedPage) {
    return (
      <div className="rounded border border-border bg-background p-8 shadow-panel">
        <p className="text-sm text-muted-foreground">Review</p>
        <h1 className="mt-1 text-2xl font-semibold">{concept.title}</h1>
        <p className="mt-4 text-sm text-muted-foreground">
          This concept has no ingested pages yet. Run ingestion before opening review.
        </p>
        <Button asChild className="mt-5">
          <Link href={`/concepts/${concept.id}/ingestion`}>Open ingestion review</Link>
        </Button>
      </div>
    );
  }

  const comments = await prisma.comment.findMany({
    where: { conceptId: concept.id, pageId: selectedPage.id },
    include: {
      author: { select: { name: true, email: true } },
      replies: {
        include: { author: { select: { name: true, email: true } } },
        orderBy: { createdAt: "asc" },
      },
      attachments: { orderBy: { createdAt: "asc" } },
    },
    orderBy: { createdAt: "asc" },
  });

  const iframeSrc = `/api/concepts/${concept.id}/versions/${selectedVersion?.id}/files/${selectedPage.path}`;
  const canExport = session.membership?.role === "OWNER" || session.membership?.role === "ADMIN";
  const canManageStatuses = canExport;
  const openComments = comments.filter((comment) => comment.status !== "RESOLVED").length;
  const pins = comments.reduce<
    Array<{
      id: string;
      number: number;
      x: number;
      y: number;
      viewportWidth: number;
      viewportHeight: number;
      targetType: string;
      selector: string | null;
    }>
  >((accumulator, comment) => {
    if (
      comment.x === null ||
      comment.y === null ||
      comment.viewportWidth === null ||
      comment.viewportHeight === null
    ) {
      return accumulator;
    }
    return [
      ...accumulator,
      {
        id: comment.id,
        number: accumulator.length + 1,
        x: comment.x,
        y: comment.y,
        viewportWidth: comment.viewportWidth,
        viewportHeight: comment.viewportHeight,
        targetType: comment.targetType,
        selector: comment.selector,
      },
    ];
  }, []);

  return (
    <div className="space-y-5">
      <ActivityRefresh />
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Prototype review</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{concept.title}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <StatusBadge status={concept.status === "READY" ? "Ready" : "Needs review"} />
            <span className="rounded bg-muted px-2 py-1 text-xs font-medium">
              {selectedVersion?.label ?? `Version ${selectedVersion?.versionNumber ?? 1}`}
            </span>
            <span className="rounded bg-muted px-2 py-1 text-xs font-medium">
              Page {pages.findIndex((page) => page.id === selectedPage.id) + 1} of {pages.length}
            </span>
            <span className="rounded bg-muted px-2 py-1 text-xs font-medium">
              {openComments} active comments
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary">
            <Link href={`/concepts/${concept.id}`}>Concept detail</Link>
          </Button>
          {canExport ? (
            <Button asChild variant="secondary">
              <Link href="/exports">Export</Link>
            </Button>
          ) : null}
        </div>
      </header>

      <nav aria-label="Concept versions" className="flex gap-2 overflow-x-auto rounded border border-border bg-background p-2 shadow-panel">
        {concept.versions.map((version) => (
          <Button
            asChild
            className="shrink-0"
            key={version.id}
            size="sm"
            variant={version.id === selectedVersion?.id ? "primary" : "secondary"}
          >
            <Link href={`/concepts/${concept.id}/review?versionId=${version.id}`}>
              v{version.versionNumber}
            </Link>
          </Button>
        ))}
      </nav>

      {requestedPageUnavailable ? (
        <p className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800" role="status">
          That page is not enabled for review. The first available page is shown instead.
        </p>
      ) : null}

      <nav aria-label="Review pages" className="flex gap-2 overflow-x-auto rounded border border-border bg-background p-2 shadow-panel">
        {pages.map((page) => (
          <Button
            asChild
            className="shrink-0"
            key={page.id}
            size="sm"
            variant={page.id === selectedPage.id ? "primary" : "secondary"}
          >
            <Link href={`/concepts/${concept.id}/review?versionId=${selectedVersion?.id}&pageId=${page.id}`}>
              {pageDisplayLabel(page)}
            </Link>
          </Button>
        ))}
      </nav>

      {error ? (
        <div className="rounded border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {error === "attachment-type"
            ? "Attachment type is not allowed."
            : error === "attachment-too-large"
              ? "Attachment must be 8 MB or smaller."
              : error === "element-selector-missing"
                ? "Select an element on the prototype before adding an element annotation."
                : error.startsWith("Too many")
                  ? error
                  : "The review action could not be completed."}
        </div>
      ) : null}

      <ReviewPinForm
        conceptId={concept.id}
        iframeSrc={iframeSrc}
        pageId={selectedPage.id}
        pageTitle={pageDisplayLabel(selectedPage)}
        pins={pins}
      />

      <section className="rounded border border-border bg-background shadow-panel">
        <div className="border-b border-border p-4">
          <h2 className="font-semibold">Comments for {pageDisplayLabel(selectedPage)}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Threads are ordered by when reviewers added them.
          </p>
        </div>
        <div className="divide-y divide-border">
          {comments.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground">
              No comments yet. Annotate an element or add a page note to get started.
            </div>
          ) : (
            comments.map((comment, index) => {
              const isDrifted = Boolean(
                selectedVersion?.isCurrent &&
                  comment.versionId &&
                  comment.versionId !== selectedVersion.id,
              );

              return (
              <article className="scroll-mt-24 p-4" id={`comment-${comment.id}`} key={comment.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">
                      {comment.targetType === "PAGE"
                        ? `Page note ${index + 1}`
                        : comment.targetType === "ELEMENT"
                          ? `Element note ${index + 1}`
                          : `Pin ${index + 1}`}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {comment.author?.name ?? comment.author?.email ?? "Unknown reviewer"} ·{" "}
                      {comment.targetType === "PAGE"
                        ? "Page note"
                        : comment.targetType === "ELEMENT"
                          ? "Element annotation"
                          : "Area pin"}
                    </p>
                  </div>
                  <span className="rounded bg-muted px-2 py-1 text-xs font-medium" data-testid="comment-status">
                    {comment.status}
                  </span>
                </div>
                {isDrifted ? (
                  <p className="mt-3 rounded border border-amber-200 bg-amber-50 p-2 text-sm text-amber-800">
                    Target drift: this comment was created on an older version.
                  </p>
                ) : null}
                {comment.targetType === "ELEMENT" && comment.selector ? (
                  <div className="mt-3 rounded border border-border bg-muted/60 p-2 text-xs" data-testid="comment-element-target">
                    <p className="truncate font-mono text-muted-foreground" title={comment.selector}>
                      {comment.selector}
                    </p>
                    {comment.textSnippet ? (
                      <p className="mt-1 text-muted-foreground">“{comment.textSnippet}”</p>
                    ) : null}
                  </div>
                ) : null}
                <p className="mt-3 text-sm leading-6">{comment.body}</p>
                {comment.attachments.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {comment.attachments.map((attachment) => (
                      <span
                        className="rounded border border-border px-2 py-1 text-xs text-muted-foreground"
                        key={attachment.id}
                      >
                        {attachment.filename} · {Math.ceil(Number(attachment.sizeBytes) / 1024)} KB
                      </span>
                    ))}
                  </div>
                ) : null}
                {comment.replies.length > 0 ? (
                  <div className="mt-4 space-y-2">
                    {comment.replies.map((reply) => (
                      <div className="rounded bg-muted p-3" key={reply.id}>
                        <p className="text-xs font-medium text-muted-foreground">
                          {reply.author?.name ?? reply.author?.email ?? "Unknown reviewer"}
                        </p>
                        <p className="mt-1 text-sm">{reply.body}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
                {canManageStatuses ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {["OPEN", "IN_PROGRESS", "RESOLVED", "REJECTED"].map((status) => (
                      <form action={updateCommentStatusAction} key={status}>
                        <input name="conceptId" type="hidden" value={concept.id} />
                        <input name="commentId" type="hidden" value={comment.id} />
                        <input name="status" type="hidden" value={status} />
                        <Button
                          disabled={comment.status === status}
                          size="sm"
                          type="submit"
                          variant={comment.status === status ? "primary" : "secondary"}
                        >
                          {status === "IN_PROGRESS" ? "In progress" : status[0] + status.slice(1).toLowerCase()}
                        </Button>
                      </form>
                    ))}
                  </div>
                ) : null}
                <form action={createReplyAction} className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <input name="conceptId" type="hidden" value={concept.id} />
                  <input name="commentId" type="hidden" value={comment.id} />
                  <label className="sr-only" htmlFor={`reply-${comment.id}`}>
                    Reply to thread {index + 1}
                  </label>
                  <input
                    className="focus-ring min-h-10 flex-1 rounded border border-border bg-background px-3 text-sm"
                    id={`reply-${comment.id}`}
                    minLength={2}
                    name="body"
                    placeholder="Reply to this thread"
                    required
                  />
                  <Button size="sm" type="submit" variant="secondary">
                    <MessageSquareReply aria-hidden="true" className="h-4 w-4" />
                    Reply
                  </Button>
                </form>
              </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
