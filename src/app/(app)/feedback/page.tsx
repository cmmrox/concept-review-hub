import Link from "next/link";
import { CommentStatus, CommentTargetType } from "@prisma/client";

import { ActivityRefresh } from "@/components/app-shell/activity-refresh";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireSession } from "@/features/auth/session";
import { markNotificationReadAction } from "@/features/notifications/actions";
import { resolvePageDisplayName } from "@/lib/friendly-page-name";
import { prisma } from "@/lib/prisma";

export default async function FeedbackPage({
  searchParams,
}: {
  searchParams: Promise<{
    attachment?: string;
    author?: string;
    page?: string;
    q?: string;
    status?: string;
    target?: string;
    version?: string;
  }>;
}) {
  const filters = await searchParams;
  const session = await requireSession();
  const workspaceId = session.workspace!.id;

  const status =
    filters.status && filters.status !== "ALL" && filters.status in CommentStatus
      ? (filters.status as CommentStatus)
      : undefined;
  const target =
    filters.target && filters.target !== "ALL" && filters.target in CommentTargetType
      ? (filters.target as CommentTargetType)
      : undefined;

  const [comments, pages, notifications] = await Promise.all([
    prisma.comment.findMany({
      where: {
        concept: { workspaceId },
        ...(status ? { status } : {}),
        ...(target ? { targetType: target } : {}),
        ...(filters.page && filters.page !== "ALL" ? { pageId: filters.page } : {}),
        ...(filters.author
          ? {
              author: {
                OR: [
                  { email: { contains: filters.author, mode: "insensitive" } },
                  { name: { contains: filters.author, mode: "insensitive" } },
                ],
              },
            }
          : {}),
        ...(filters.q
          ? { body: { contains: filters.q, mode: "insensitive" } }
          : {}),
        ...(filters.attachment === "WITH" ? { attachments: { some: {} } } : {}),
        ...(filters.attachment === "WITHOUT" ? { attachments: { none: {} } } : {}),
        ...(filters.version === "CURRENT" ? { version: { isCurrent: true } } : {}),
        ...(filters.version === "DRIFTED" ? { version: { isCurrent: false } } : {}),
      },
      include: {
        author: { select: { name: true, email: true } },
        concept: { select: { id: true, title: true } },
        page: { select: { id: true, path: true, title: true, displayName: true } },
        version: { select: { id: true, label: true, versionNumber: true, isCurrent: true } },
        attachments: { select: { id: true } },
        replies: { select: { id: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 100,
    }),
    prisma.conceptPage.findMany({
      where: { concept: { workspaceId } },
      select: { id: true, path: true, title: true, displayName: true, concept: { select: { title: true } } },
      orderBy: { path: "asc" },
      take: 200,
    }),
    prisma.notification.findMany({
      where: { workspaceId, userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  const unreadCount = notifications.filter((notification) => !notification.readAt).length;

  return (
    <div className="space-y-6">
      <ActivityRefresh intervalMs={7000} />
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Feedback</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Filter, reply to, and resolve feedback across concepts.
          </p>
        </div>
        <span className="rounded bg-muted px-2 py-1 text-xs font-medium">
          {unreadCount} unread notifications
        </span>
      </header>

      <section className="rounded border border-border bg-background p-4 shadow-panel">
        <form className="grid gap-3 lg:grid-cols-7">
          <input
            aria-label="Search feedback"
            className="focus-ring h-10 rounded border border-border bg-background px-3 text-sm lg:col-span-2"
            defaultValue={filters.q ?? ""}
            name="q"
            placeholder="Search feedback"
          />
          <select aria-label="Filter by status" className="focus-ring h-10 rounded border border-border bg-background px-3 text-sm" defaultValue={filters.status ?? "ALL"} name="status">
            <option value="ALL">All statuses</option>
            {Object.values(CommentStatus).map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <select aria-label="Filter by target" className="focus-ring h-10 rounded border border-border bg-background px-3 text-sm" defaultValue={filters.target ?? "ALL"} name="target">
            <option value="ALL">All targets</option>
            {Object.values(CommentTargetType).map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <select aria-label="Filter by page" className="focus-ring h-10 rounded border border-border bg-background px-3 text-sm" defaultValue={filters.page ?? "ALL"} name="page">
            <option value="ALL">All pages</option>
            {pages.map((page) => (
              <option key={page.id} value={page.id}>
                {page.concept.title} · {resolvePageDisplayName(page)}
              </option>
            ))}
          </select>
          <select aria-label="Filter by attachment" className="focus-ring h-10 rounded border border-border bg-background px-3 text-sm" defaultValue={filters.attachment ?? "ALL"} name="attachment">
            <option value="ALL">Any files</option>
            <option value="WITH">With attachments</option>
            <option value="WITHOUT">No attachments</option>
          </select>
          <select aria-label="Filter by version" className="focus-ring h-10 rounded border border-border bg-background px-3 text-sm" defaultValue={filters.version ?? "ALL"} name="version">
            <option value="ALL">All versions</option>
            <option value="CURRENT">Current version</option>
            <option value="DRIFTED">Drifted targets</option>
          </select>
          <input
            aria-label="Filter by author"
            className="focus-ring h-10 rounded border border-border bg-background px-3 text-sm lg:col-span-2"
            defaultValue={filters.author ?? ""}
            name="author"
            placeholder="Author name or email"
          />
          <Button className="lg:col-span-1" type="submit">
            Apply filters
          </Button>
          <Button asChild className="lg:col-span-1" variant="secondary">
            <Link href="/feedback">Reset</Link>
          </Button>
        </form>
      </section>

      <section className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <div className="rounded border border-border bg-background shadow-panel">
          <div className="border-b border-border p-4">
            <h2 className="font-semibold">Feedback inbox</h2>
            <p className="mt-1 text-sm text-muted-foreground">{comments.length} matching comments</p>
          </div>
          {comments.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No feedback matches these filters.</p>
          ) : (
            <div className="divide-y divide-border">
              {comments.map((comment) => {
                const reviewHref = `/concepts/${comment.concept.id}/review?versionId=${comment.versionId ?? ""}&pageId=${comment.pageId ?? ""}#comment-${comment.id}`;
                return (
                  <article className="p-4" key={comment.id}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">{comment.concept.title}</p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {comment.page ? resolvePageDisplayName(comment.page) : "Unknown page"}{" "}
                          ·{" "}
                          {comment.author?.name ?? comment.author?.email ?? "Guest or deleted user"}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <span className="rounded bg-muted px-2 py-1 text-xs font-medium">
                          {comment.status}
                        </span>
                        <span className="rounded bg-muted px-2 py-1 text-xs font-medium">
                          {comment.targetType}
                        </span>
                        {comment.version && !comment.version.isCurrent ? (
                          <span className="rounded bg-amber-100 px-2 py-1 text-xs font-medium text-amber-800">
                            Target drift
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <p className="mt-3 text-sm leading-6">{comment.body}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span>{comment.replies.length} replies</span>
                      <span>{comment.attachments.length} attachments</span>
                      <span>
                        {comment.version?.label ?? `Version ${comment.version?.versionNumber ?? "unknown"}`}
                      </span>
                    </div>
                    <Button asChild className="mt-3" size="sm" variant="secondary">
                      <Link href={reviewHref}>Open in review</Link>
                    </Button>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <aside className="rounded border border-border bg-background shadow-panel">
          <div className="border-b border-border p-4">
            <h2 className="font-semibold">Notifications</h2>
            <p className="mt-1 text-sm text-muted-foreground">Mentions and review activity for you.</p>
          </div>
          {notifications.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No notifications yet.</p>
          ) : (
            <div className="divide-y divide-border">
              {notifications.map((notification) => (
                <article className="p-4" key={notification.id}>
                  <p className="text-sm font-medium">{notification.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{notification.body}</p>
                  <div className="mt-3 flex gap-2">
                    {notification.conceptId && notification.commentId ? (
                      <Button asChild size="sm" variant="secondary">
                        <Link href={`/feedback?q=${notification.commentId}`}>View</Link>
                      </Button>
                    ) : null}
                    {!notification.readAt ? (
                      <form action={markNotificationReadAction}>
                        <input name="notificationId" type="hidden" value={notification.id} />
                        <SubmitButton pendingLabel="Marking…" size="sm">
                          Mark read
                        </SubmitButton>
                      </form>
                    ) : (
                      <span className="rounded bg-muted px-2 py-1 text-xs font-medium">Read</span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </aside>
      </section>
    </div>
  );
}
