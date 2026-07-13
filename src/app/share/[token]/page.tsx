import { SharePermission } from "@prisma/client";

import { Button } from "@/components/ui/button";
import {
  createGuestCommentAction,
  unlockShareLinkAction,
} from "@/features/sharing/actions";
import { tryRecordAuditEvent } from "@/features/audit/log";
import { findValidShareLink, isShareUnlocked } from "@/features/sharing/access";
import { SharePrototypeViewer } from "@/features/sharing/share-prototype-viewer";
import { prisma } from "@/lib/prisma";

export default async function GuestSharePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string; pageId?: string }>;
}) {
  const { token } = await params;
  const { error, pageId } = await searchParams;
  const shareLink = await findValidShareLink(token);

  if (!shareLink) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-surface p-6">
        <div className="max-w-md rounded border border-border bg-background p-6 text-center shadow-panel">
          <p className="text-sm text-muted-foreground">Shared Concept</p>
          <h1 className="mt-1 text-2xl font-semibold">This link is unavailable</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            The share link may have expired, been revoked, or never existed.
          </p>
        </div>
      </main>
    );
  }

  const unlocked = !shareLink.passwordHash || (await isShareUnlocked(shareLink.id, token));

  if (!unlocked) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-surface p-6">
        <form action={unlockShareLinkAction} className="w-full max-w-md rounded border border-border bg-background p-6 shadow-panel">
          <input name="token" type="hidden" value={token} />
          <p className="text-sm text-muted-foreground">Shared Concept</p>
          <h1 className="mt-1 text-2xl font-semibold">{shareLink.concept.title}</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Enter the password to open this shared review.
          </p>
          {error ? (
            <p className="mt-3 rounded border border-destructive/30 bg-destructive/10 p-2 text-sm text-destructive">
              {error === "invalid-password"
                ? "Password is incorrect."
                : error.startsWith("Too many")
                  ? error
                  : "Unable to unlock this link."}
            </p>
          ) : null}
          <label className="mt-5 block text-sm font-medium" htmlFor="share-password">
            Password
          </label>
          <input
            className="focus-ring mt-2 h-10 w-full rounded border border-border bg-background px-3 text-sm"
            id="share-password"
            name="password"
            required
            type="password"
          />
          <Button className="mt-4 w-full" type="submit">
            Open shared review
          </Button>
        </form>
      </main>
    );
  }

  await tryRecordAuditEvent({
    workspaceId: shareLink.concept.workspaceId,
    action: "share_link.visited",
    entityType: "ShareLink",
    entityId: shareLink.id,
    metadata: { conceptId: shareLink.conceptId },
  });

  const selectedPage =
    shareLink.version.pages.find((page) => page.id === pageId) ??
    shareLink.version.pages.find((page) => page.path === shareLink.version.entryPage) ??
    shareLink.version.pages[0];

  const comments = selectedPage
    ? await prisma.comment.findMany({
        where: {
          conceptId: shareLink.conceptId,
          pageId: selectedPage.id,
          ...(shareLink.hideInternalComments ? { isInternal: false } : {}),
        },
        include: {
          replies: {
            where: shareLink.hideInternalComments ? { isInternal: false } : {},
            orderBy: { createdAt: "asc" },
          },
        },
        orderBy: { createdAt: "asc" },
      })
    : [];

  const canComment = shareLink.permission === SharePermission.COMMENT;

  return (
    <main className="min-h-screen bg-surface">
      <header className="flex items-center justify-between gap-3 border-b border-border bg-background px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Shared Concept</p>
          <h1 className="truncate font-semibold">{shareLink.concept.title}</h1>
        </div>
        <span className="shrink-0 rounded bg-muted px-2 py-1 text-xs font-medium">
          {canComment ? "Can comment" : "View only"}
        </span>
      </header>
      <div className="grid gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="min-w-0 rounded border border-border bg-background p-3 shadow-panel sm:p-6">
          {selectedPage ? (
            <SharePrototypeViewer
              conceptTitle={shareLink.concept.title}
              key={selectedPage.id}
              pages={shareLink.version.pages.map((page) => ({
                id: page.id,
                path: page.path,
                title: page.title,
                displayName: page.displayName,
              }))}
              selectedPage={{
                id: selectedPage.id,
                path: selectedPage.path,
                title: selectedPage.title,
                displayName: selectedPage.displayName,
              }}
              token={token}
            />
          ) : (
            <p className="text-sm text-muted-foreground">This shared concept has no ingested pages.</p>
          )}
        </section>
        <aside className="rounded border border-border bg-background p-4 shadow-panel">
          <h2 className="font-semibold">Public feedback</h2>
          {error ? (
            <p className="mt-3 rounded border border-destructive/30 bg-destructive/10 p-2 text-sm text-destructive">
              {error === "view-only"
                ? "This link is view only."
                : error === "password-required"
                  ? "Password is required."
                  : error.startsWith("Too many")
                    ? error
                    : "The share action could not be completed."}
            </p>
          ) : null}
          <div className="mt-4 space-y-3">
            {comments.length === 0 ? (
              <p className="text-sm text-muted-foreground">No public comments yet.</p>
            ) : (
              comments.map((comment) => (
                <article className="rounded border border-border p-3" id={`comment-${comment.id}`} key={comment.id}>
                  <p className="text-sm">{comment.body}</p>
                  {comment.replies.length > 0 ? (
                    <div className="mt-2 space-y-2">
                      {comment.replies.map((reply) => (
                        <p className="rounded bg-muted p-2 text-sm" key={reply.id}>
                          {reply.body}
                        </p>
                      ))}
                    </div>
                  ) : null}
                </article>
              ))
            )}
          </div>
          {canComment && selectedPage ? (
            <form action={createGuestCommentAction} className="mt-5 space-y-3">
              <input name="token" type="hidden" value={token} />
              <input name="conceptId" type="hidden" value={shareLink.conceptId} />
              <input name="pageId" type="hidden" value={selectedPage.id} />
              <label className="block text-sm font-medium" htmlFor="guest-name">
                Name
              </label>
              <input
                className="focus-ring h-10 w-full rounded border border-border bg-background px-3 text-sm"
                id="guest-name"
                name="guestName"
                required
              />
              <label className="block text-sm font-medium" htmlFor="guest-comment">
                Comment
              </label>
              <textarea
                className="focus-ring min-h-28 w-full rounded border border-border bg-background px-3 py-2 text-sm"
                id="guest-comment"
                name="body"
                required
              />
              <Button className="w-full" type="submit">
                Add public comment
              </Button>
            </form>
          ) : (
            <p className="mt-5 text-sm text-muted-foreground">This link allows viewing only.</p>
          )}
        </aside>
      </div>
    </main>
  );
}
