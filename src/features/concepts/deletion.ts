import "server-only";

import { recordAuditEvent } from "@/features/audit/log";
import { prisma } from "@/lib/prisma";
import { deleteObject, deleteObjectPrefix } from "@/server/storage/objects";

export type DeleteConceptResult =
  | { ok: true; title: string }
  | { ok: false; code: "not-found" | "confirmation-mismatch" };

export async function deleteConcept({
  actorId,
  conceptId,
  confirmation,
  workspaceId,
}: {
  actorId: string;
  conceptId: string;
  confirmation: string;
  workspaceId: string;
}): Promise<DeleteConceptResult> {
  const concept = await prisma.concept.findFirst({
    where: { id: conceptId, workspaceId },
    select: {
      id: true,
      title: true,
      slug: true,
      pageCount: true,
      commentCount: true,
      originalZipKey: true,
      files: { select: { storageKey: true } },
      comments: {
        select: {
          id: true,
          attachments: { select: { storageKey: true } },
        },
      },
      exports: { select: { storageKey: true } },
      versions: { select: { originalZipKey: true } },
    },
  });

  if (!concept) {
    return { ok: false, code: "not-found" };
  }
  if (confirmation !== concept.title) {
    return { ok: false, code: "confirmation-mismatch" };
  }

  const commentIds = concept.comments.map(({ id }) => id);
  const workspaceStoragePrefix = `workspaces/${workspaceId}/`;
  const individualStorageKeys = new Set(
    [
      concept.originalZipKey,
      ...concept.files.map(({ storageKey }) => storageKey),
      ...concept.versions.map(({ originalZipKey }) => originalZipKey),
      ...concept.comments.flatMap(({ attachments }) =>
        attachments.map(({ storageKey }) => storageKey),
      ),
      ...concept.exports.map(({ storageKey }) => storageKey),
    ].filter(
      (storageKey): storageKey is string =>
        typeof storageKey === "string" && storageKey.startsWith(workspaceStoragePrefix),
    ),
  );

  // Audit events referencing the concept are intentionally retained: the audit
  // log is append-only history, and deletion itself must stay traceable.
  await prisma.$transaction(async (tx) => {
    await tx.notification.deleteMany({
      where: {
        OR: [
          { conceptId: concept.id },
          ...(commentIds.length > 0 ? [{ commentId: { in: commentIds } }] : []),
        ],
      },
    });
    await tx.exportRecord.deleteMany({ where: { conceptId: concept.id } });
    await tx.concept.delete({ where: { id: concept.id } });
    await recordAuditEvent(tx, {
      workspaceId,
      actorId,
      action: "concept.deleted",
      entityType: "concept",
      entityId: concept.id,
      metadata: {
        title: concept.title,
        slug: concept.slug,
        pageCount: concept.pageCount,
        commentCount: concept.commentCount,
        versionCount: concept.versions.length,
        exportCount: concept.exports.length,
      },
    });
  });

  await Promise.all([
    deleteObjectPrefix(`workspaces/${workspaceId}/concepts/${concept.id}`),
    ...[...individualStorageKeys].map((storageKey) => deleteObject(storageKey)),
  ]);

  return { ok: true, title: concept.title };
}
