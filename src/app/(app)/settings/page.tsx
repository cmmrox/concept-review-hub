import { WorkspaceRole } from "@prisma/client";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { StatusBadge } from "@/components/ui/status-badge";
import { createInvitationAction } from "@/features/auth/actions";
import { requireWorkspaceRole } from "@/features/auth/session";
import {
  removeMemberAction,
  updateMemberRoleAction,
  updateWorkspaceLimitsAction,
} from "@/features/workspace/actions";
import { getDependencyStatuses } from "@/features/workspace/dependency-status";
import { auditLogPageSize, decodeAuditCursor, listAuditEvents } from "@/features/audit/queries";
import { prisma } from "@/lib/prisma";

// Values must match the entityType strings written by recordAuditEvent call sites.
const auditEntityOptions = [
  "ALL",
  "workspace",
  "workspace_member",
  "workspace_invitation",
  "user",
  "concept",
  "ConceptVersion",
  "Comment",
  "ShareLink",
  "ExportRecord",
  "Notification",
];

function bytesToNumber(value: bigint | number | null | undefined) {
  return Number(value ?? 0);
}

function formatBytes(value: bigint | number | null | undefined) {
  const bytes = bytesToNumber(value);
  if (bytes === 0) {
    return "0 B";
  }
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const amount = bytes / 1024 ** index;
  return `${amount.toFixed(amount >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}

function bytesToMb(value: bigint | number) {
  return Math.max(1, Math.round(bytesToNumber(value) / 1024 / 1024));
}

function bytesToGb(value: bigint | number) {
  return Math.max(1, Math.round(bytesToNumber(value) / 1024 / 1024 / 1024));
}

function redactMetadata(value: unknown): unknown {
  if (!value || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(redactMetadata);
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => {
      const lowerKey = key.toLowerCase();
      if (
        lowerKey.includes("token") ||
        lowerKey.includes("password") ||
        lowerKey.includes("hash") ||
        lowerKey.includes("secret")
      ) {
        return [key, "[redacted]"];
      }
      return [key, redactMetadata(item)];
    }),
  );
}

function metadataPreview(value: unknown) {
  if (!value) {
    return "No metadata";
  }
  return JSON.stringify(redactMetadata(value));
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{
    action?: string;
    entity?: string;
    q?: string;
    error?: string;
    cursor?: string;
  }>;
}) {
  const session = await requireWorkspaceRole(["OWNER", "ADMIN"]);
  const workspaceId = session.workspace!.id;
  const filters = await searchParams;
  const canManageRoles = session.membership?.role === WorkspaceRole.OWNER;
  const selectedEntity =
    filters.entity && auditEntityOptions.includes(filters.entity) && filters.entity !== "ALL"
      ? filters.entity
      : undefined;
  const actionQuery = filters.action?.trim();
  const freeTextQuery = filters.q?.trim();
  const auditCursor = decodeAuditCursor(filters.cursor);
  const auditFilterParams = new URLSearchParams();
  if (actionQuery) auditFilterParams.set("action", actionQuery);
  if (selectedEntity) auditFilterParams.set("entity", selectedEntity);
  if (freeTextQuery) auditFilterParams.set("q", freeTextQuery);

  const [
    workspace,
    members,
    invitations,
    auditPage,
    conceptStats,
    fileStats,
    attachmentStats,
    exportStats,
    dependencyStatuses,
  ] = await Promise.all([
    prisma.workspace.findUniqueOrThrow({
      where: { id: workspaceId },
      select: {
        id: true,
        name: true,
        uploadLimitBytes: true,
        storageLimitBytes: true,
        _count: { select: { concepts: true, exports: true, invitations: true } },
      },
    }),
    prisma.workspaceMember.findMany({
      where: { workspaceId },
      include: { user: true },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    }),
    prisma.workspaceInvitation.findMany({
      where: { workspaceId, acceptedAt: null, revokedAt: null },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    listAuditEvents({
      workspaceId,
      filters: {
        entityType: selectedEntity,
        actionContains: actionQuery,
        search: freeTextQuery,
      },
      cursor: auditCursor,
    }),
    prisma.concept.aggregate({
      where: { workspaceId },
      _sum: { commentCount: true, pageCount: true },
      _count: { _all: true },
    }),
    prisma.conceptFile.aggregate({
      where: { concept: { workspaceId } },
      _sum: { sizeBytes: true },
      _count: { _all: true },
    }),
    prisma.commentAttachment.aggregate({
      where: { comment: { concept: { workspaceId } } },
      _sum: { sizeBytes: true },
      _count: { _all: true },
    }),
    prisma.exportRecord.aggregate({
      where: { workspaceId },
      _count: { _all: true },
    }),
    getDependencyStatuses(),
  ]);

  const storedBytes = bytesToNumber(fileStats._sum.sizeBytes) + bytesToNumber(attachmentStats._sum.sizeBytes);
  const storageLimitBytes = bytesToNumber(workspace.storageLimitBytes);
  const storagePercent =
    storageLimitBytes > 0 ? Math.min(100, Math.round((storedBytes / storageLimitBytes) * 100)) : 0;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Workspace Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Members, roles, storage, audit log, and security policies.
        </p>
      </header>

      {filters.error ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {filters.error}
        </p>
      ) : null}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded border border-border bg-background p-4 shadow-panel">
          <p className="text-sm text-muted-foreground">Members</p>
          <p className="mt-2 text-2xl font-semibold">{members.length}</p>
          <p className="mt-1 text-xs text-muted-foreground">{invitations.length} pending invites</p>
        </div>
        <div className="rounded border border-border bg-background p-4 shadow-panel">
          <p className="text-sm text-muted-foreground">Concepts</p>
          <p className="mt-2 text-2xl font-semibold">{conceptStats._count._all}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {conceptStats._sum.pageCount ?? 0} pages, {conceptStats._sum.commentCount ?? 0} comments
          </p>
        </div>
        <div className="rounded border border-border bg-background p-4 shadow-panel">
          <p className="text-sm text-muted-foreground">Storage usage</p>
          <p className="mt-2 text-2xl font-semibold">{formatBytes(storedBytes)}</p>
          <div className="mt-3 h-2 rounded bg-muted">
            <div className="h-2 rounded bg-primary" style={{ width: `${storagePercent}%` }} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {storagePercent}% of {formatBytes(workspace.storageLimitBytes)}
          </p>
        </div>
        <div className="rounded border border-border bg-background p-4 shadow-panel">
          <p className="text-sm text-muted-foreground">Exports</p>
          <p className="mt-2 text-2xl font-semibold">{exportStats._count._all}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {fileStats._count._all} files, {attachmentStats._count._all} attachments
          </p>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="rounded border border-border bg-background shadow-panel">
          <div className="border-b border-border p-4">
            <h2 className="font-semibold">Members</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Manage workspace access for {workspace.name}. Owner-only actions protect the last owner.
            </p>
          </div>
          <div className="divide-y divide-border">
            {members.map((member) => (
              <div
                className="grid gap-3 p-4 lg:grid-cols-[1fr_180px_210px]"
                data-testid={`member-row-${member.user.email}`}
                key={member.id}
              >
                <div>
                  <p className="font-medium">{member.user.name}</p>
                  <p className="text-sm text-muted-foreground">{member.user.email}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {member.joinedAt ? `Joined ${member.joinedAt.toLocaleDateString()}` : "Invited"}
                  </p>
                </div>
                <div>
                  <StatusBadge status={member.role} />
                  <p className="mt-2 text-xs text-muted-foreground">{member.userId === session.user.id ? "You" : "Member"}</p>
                </div>
                {canManageRoles ? (
                  <div className="flex flex-wrap items-start gap-2">
                    <form action={updateMemberRoleAction} className="flex gap-2">
                      <input name="memberId" type="hidden" value={member.id} />
                      <label className="sr-only" htmlFor={`role-${member.id}`}>
                        Role
                      </label>
                      <select
                        className="h-9 rounded border border-border bg-background px-2 text-sm"
                        defaultValue={member.role}
                        id={`role-${member.id}`}
                        name="role"
                      >
                        <option value={WorkspaceRole.OWNER}>Owner</option>
                        <option value={WorkspaceRole.ADMIN}>Admin</option>
                        <option value={WorkspaceRole.REVIEWER}>Reviewer</option>
                      </select>
                      <SubmitButton pendingLabel="Saving…" size="sm" variant="secondary">
                        Save
                      </SubmitButton>
                    </form>
                    <form action={removeMemberAction}>
                      <input name="memberId" type="hidden" value={member.id} />
                      <SubmitButton pendingLabel="Removing…" size="sm" variant="ghost">
                        Remove
                      </SubmitButton>
                    </form>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Owners manage roles.</p>
                )}
              </div>
            ))}
          </div>
        </div>

        <aside className="space-y-4">
          <form action={createInvitationAction} className="rounded border border-border bg-background p-4 shadow-panel">
            <h2 className="font-semibold">Invite member</h2>
            <label className="mt-4 block text-sm font-medium" htmlFor="email">
              Email
              <input
                className="mt-2 w-full rounded border border-border px-3 py-2"
                id="email"
                name="email"
                required
                type="email"
              />
            </label>
            <label className="mt-4 block text-sm font-medium" htmlFor="inviteRole">
              Invite role
              <select
                className="mt-2 w-full rounded border border-border px-3 py-2"
                defaultValue={WorkspaceRole.REVIEWER}
                id="inviteRole"
                name="role"
              >
                <option value={WorkspaceRole.ADMIN}>Admin</option>
                <option value={WorkspaceRole.REVIEWER}>Reviewer</option>
              </select>
            </label>
            <SubmitButton className="mt-5 w-full" pendingLabel="Sending invite…">
              Invite member
            </SubmitButton>
          </form>

          <form action={updateWorkspaceLimitsAction} className="rounded border border-border bg-background p-4 shadow-panel">
            <h2 className="font-semibold">Workspace limits</h2>
            <label className="mt-4 block text-sm font-medium" htmlFor="uploadLimitMb">
              ZIP upload limit (MB)
              <input
                className="mt-2 w-full rounded border border-border px-3 py-2"
                defaultValue={bytesToMb(workspace.uploadLimitBytes)}
                disabled={!canManageRoles}
                id="uploadLimitMb"
                max={5120}
                min={1}
                name="uploadLimitMb"
                type="number"
              />
            </label>
            <label className="mt-4 block text-sm font-medium" htmlFor="storageLimitGb">
              Storage limit (GB)
              <input
                className="mt-2 w-full rounded border border-border px-3 py-2"
                defaultValue={bytesToGb(workspace.storageLimitBytes)}
                disabled={!canManageRoles}
                id="storageLimitGb"
                max={10240}
                min={1}
                name="storageLimitGb"
                type="number"
              />
            </label>
            <SubmitButton
              className="mt-5 w-full"
              disabled={!canManageRoles}
              pendingLabel="Saving limits…"
              variant="secondary"
            >
              Save limits
            </SubmitButton>
          </form>

          <div className="rounded border border-border bg-background p-4 shadow-panel">
            <h2 className="font-semibold">Dependency status</h2>
            <div className="mt-3 space-y-3">
              {dependencyStatuses.map((dependency) => (
                <div className="flex items-start justify-between gap-3" key={dependency.label}>
                  <div>
                    <p className="text-sm font-medium">{dependency.label}</p>
                    <p className="text-xs text-muted-foreground">{dependency.detail}</p>
                  </div>
                  <StatusBadge status={dependency.status} />
                </div>
              ))}
            </div>
          </div>
        </aside>
      </section>

      <section className="rounded border border-border bg-background shadow-panel">
        <div className="border-b border-border p-4">
          <h2 className="font-semibold">Audit log</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Search immutable workspace events. Sensitive token, hash, password, and secret metadata is redacted.
          </p>
          <form className="mt-4 grid gap-2 md:grid-cols-[1fr_180px_1fr_auto]">
            <input
              aria-label="Filter audit actions"
              className="h-9 rounded border border-border px-3 text-sm"
              defaultValue={filters.action}
              name="action"
              placeholder="Action contains"
              type="search"
            />
            <select
              aria-label="Filter audit entity"
              className="h-9 rounded border border-border bg-background px-3 text-sm"
              defaultValue={selectedEntity ?? "ALL"}
              name="entity"
            >
              {auditEntityOptions.map((entity) => (
                <option key={entity} value={entity}>
                  {entity === "ALL" ? "All entities" : entity}
                </option>
              ))}
            </select>
            <input
              aria-label="Search audit actors or events"
              className="h-9 rounded border border-border px-3 text-sm"
              defaultValue={filters.q}
              name="q"
              placeholder="Actor or event search"
              type="search"
            />
            <Button size="sm" type="submit" variant="secondary">
              Filter
            </Button>
          </form>
        </div>
        <div className="divide-y divide-border">
          {auditPage.events.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No audit events match the current filters.</p>
          ) : (
            auditPage.events.map((event) => (
              <article
                className="grid gap-3 p-4 lg:grid-cols-[220px_1fr_260px]"
                data-testid="audit-event-row"
                key={event.id}
              >
                <div>
                  <p className="text-sm font-medium">{event.action}</p>
                  <p className="text-xs text-muted-foreground">{event.createdAt.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">
                    {event.entityType}
                    {event.entityId ? `: ${event.entityId}` : ""}
                  </p>
                  <p className="mt-1 break-words font-mono text-xs text-muted-foreground">
                    {metadataPreview(event.metadata)}
                  </p>
                </div>
                <p className="text-sm text-muted-foreground">
                  {event.actor ? `${event.actor.name} (${event.actor.email})` : "System"}
                </p>
              </article>
            ))
          )}
        </div>
        {auditCursor || auditPage.nextCursor ? (
          <nav
            aria-label="Audit log pages"
            className="flex items-center justify-between border-t border-border p-4"
          >
            {auditCursor ? (
              <Button asChild size="sm" variant="secondary">
                <Link href={`/settings?${auditFilterParams.toString()}`}>← Newest events</Link>
              </Button>
            ) : (
              <span className="text-sm text-muted-foreground">Newest events</span>
            )}
            <p className="text-sm text-muted-foreground">{auditLogPageSize} events per page</p>
            {auditPage.nextCursor ? (
              <Button asChild size="sm" variant="secondary">
                <Link
                  data-testid="audit-older-link"
                  href={`/settings?${new URLSearchParams([
                    ...auditFilterParams,
                    ["cursor", auditPage.nextCursor],
                  ]).toString()}`}
                >
                  Older events →
                </Link>
              </Button>
            ) : (
              <span className="text-sm text-muted-foreground">End of history</span>
            )}
          </nav>
        ) : null}
      </section>
    </div>
  );
}
