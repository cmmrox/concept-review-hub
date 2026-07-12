import "server-only";

import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

export const auditLogPageSize = 50;

export type AuditLogFilters = {
  entityType?: string;
  actionContains?: string;
  search?: string;
  from?: Date;
  to?: Date;
};

export type AuditCursor = {
  createdAt: Date;
  id: string;
};

export function encodeAuditCursor(cursor: AuditCursor) {
  return Buffer.from(`${cursor.createdAt.toISOString()}|${cursor.id}`).toString("base64url");
}

export function decodeAuditCursor(raw: string | undefined | null): AuditCursor | null {
  if (!raw) {
    return null;
  }
  let decoded: string;
  try {
    decoded = Buffer.from(raw, "base64url").toString("utf8");
  } catch {
    return null;
  }
  const separator = decoded.lastIndexOf("|");
  if (separator <= 0) {
    return null;
  }
  const createdAt = new Date(decoded.slice(0, separator));
  const id = decoded.slice(separator + 1);
  if (Number.isNaN(createdAt.getTime()) || !id) {
    return null;
  }
  return { createdAt, id };
}

export function buildAuditWhere(
  workspaceId: string,
  filters: AuditLogFilters,
  cursor: AuditCursor | null,
): Prisma.AuditEventWhereInput {
  const conditions: Prisma.AuditEventWhereInput[] = [{ workspaceId }];

  if (filters.entityType) {
    conditions.push({ entityType: filters.entityType });
  }
  if (filters.actionContains) {
    conditions.push({ action: { contains: filters.actionContains, mode: "insensitive" } });
  }
  if (filters.search) {
    conditions.push({
      OR: [
        { action: { contains: filters.search, mode: "insensitive" } },
        { entityType: { contains: filters.search, mode: "insensitive" } },
        { entityId: filters.search },
        { actor: { is: { email: { contains: filters.search, mode: "insensitive" } } } },
        { actor: { is: { name: { contains: filters.search, mode: "insensitive" } } } },
      ],
    });
  }
  if (filters.from) {
    conditions.push({ createdAt: { gte: filters.from } });
  }
  if (filters.to) {
    conditions.push({ createdAt: { lte: filters.to } });
  }
  if (cursor) {
    // Keyset pagination: strictly older than the cursor row in the
    // (createdAt DESC, id DESC) ordering. Avoids OFFSET scans on large logs.
    conditions.push({
      OR: [
        { createdAt: { lt: cursor.createdAt } },
        { createdAt: cursor.createdAt, id: { lt: cursor.id } },
      ],
    });
  }

  return { AND: conditions };
}

export async function listAuditEvents({
  workspaceId,
  filters = {},
  cursor = null,
  pageSize = auditLogPageSize,
}: {
  workspaceId: string;
  filters?: AuditLogFilters;
  cursor?: AuditCursor | null;
  pageSize?: number;
}) {
  const rows = await prisma.auditEvent.findMany({
    where: buildAuditWhere(workspaceId, filters, cursor),
    include: { actor: { select: { name: true, email: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: pageSize + 1,
  });

  const events = rows.slice(0, pageSize);
  const lastEvent = events[events.length - 1];
  return {
    events,
    nextCursor:
      rows.length > pageSize && lastEvent
        ? encodeAuditCursor({ createdAt: lastEvent.createdAt, id: lastEvent.id })
        : null,
  };
}
