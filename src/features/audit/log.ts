import "server-only";

import type { Prisma, PrismaClient } from "@prisma/client";

import { logEvent } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

export const AUDIT_ACTIONS = [
  "comment.created",
  "comment.reply_created",
  "comment.status_updated",
  "concept.deleted",
  "concept.ingested",
  "concept.pages_configured",
  "concept.review_index_approved",
  "concept.uploaded",
  "concept.version_uploaded",
  "export.completed",
  "export.downloaded",
  "notification.marked_read",
  "share_link.created",
  "share_link.guest_comment_created",
  "share_link.password_failed",
  "share_link.revoked",
  "share_link.unlocked",
  "share_link.visited",
  "user.logged_in",
  "user.logged_out",
  "user.login_failed",
  "user.registered",
  "workspace.created",
  "workspace.invitation_created",
  "workspace.limits_updated",
  "workspace.member_removed",
  "workspace.member_role_updated",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export type AuditDbClient = PrismaClient | Prisma.TransactionClient;

export type AuditEventInput = {
  workspaceId: string | null;
  actorId?: string | null;
  action: AuditAction;
  entityType: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonValue;
};

// Returns the PrismaPromise unwrapped so callers can use it inside both
// interactive and array-form $transaction calls.
export function recordAuditEvent(db: AuditDbClient, input: AuditEventInput) {
  return db.auditEvent.create({
    data: {
      workspaceId: input.workspaceId,
      actorId: input.actorId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      metadata: input.metadata,
    },
  });
}

// For read paths (page views, downloads) where a logging failure must never
// break the request the user is performing.
export async function tryRecordAuditEvent(input: AuditEventInput) {
  try {
    await recordAuditEvent(prisma, input);
  } catch (error) {
    logEvent("error", "audit.record_failed", {
      action: input.action,
      entityType: input.entityType,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}
