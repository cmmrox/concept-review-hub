"use server";

import { CommentStatus, CommentTargetType, WorkspaceRole } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { recordAuditEvent } from "@/features/audit/log";
import { requireSession } from "@/features/auth/session";
import { createMentionNotifications } from "@/features/notifications/service";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, rateLimitMessage } from "@/server/security/rate-limit";
import { putObject } from "@/server/storage/objects";

const maxAttachmentBytes = 8 * 1024 * 1024;
const allowedAttachmentTypes = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
]);

const commentSchema = z.object({
  conceptId: z.string().min(1),
  pageId: z.string().min(1),
  body: z.string().trim().min(3).max(4000),
  targetType: z.nativeEnum(CommentTargetType).default(CommentTargetType.AREA),
  x: z.coerce.number().int().min(0).optional(),
  y: z.coerce.number().int().min(0).optional(),
  // Document dimensions at zoom 1; long prototype pages can be far taller
  // than a screen, so the bound is generous. Keep in sync with
  // `maxStoredDimension` in pin-geometry.ts.
  viewportWidth: z.coerce.number().int().min(1).max(100000).optional(),
  viewportHeight: z.coerce.number().int().min(1).max(100000).optional(),
  selector: z.string().trim().max(1000).optional(),
  textSnippet: z.string().trim().max(300).optional(),
  isInternal: z.coerce.boolean().default(false),
});

const replySchema = z.object({
  conceptId: z.string().min(1),
  commentId: z.string().min(1),
  body: z.string().trim().min(2).max(4000),
});

const statusSchema = z.object({
  conceptId: z.string().min(1),
  commentId: z.string().min(1),
  status: z.nativeEnum(CommentStatus),
});

async function requireConceptAccess(conceptId: string) {
  const session = await requireSession();
  if (!session.workspace) {
    redirect("/login");
  }

  const concept = await prisma.concept.findFirst({
    where: { id: conceptId, workspaceId: session.workspace.id },
    select: { id: true, workspaceId: true },
  });

  if (!concept) {
    redirect("/concepts?error=not-found");
  }

  return { concept, session };
}

function attachmentFromForm(formData: FormData) {
  const value = formData.get("attachment");
  if (!(value instanceof File) || value.size === 0) {
    return { error: null, file: null };
  }
  if (value.size > maxAttachmentBytes) {
    return { error: "attachment-too-large", file: null };
  }
  if (!allowedAttachmentTypes.has(value.type)) {
    return { error: "attachment-type", file: null };
  }
  return { error: null, file: value };
}

export async function createCommentAction(formData: FormData) {
  const input = commentSchema.parse({
    conceptId: formData.get("conceptId"),
    pageId: formData.get("pageId"),
    body: formData.get("body"),
    targetType: formData.get("targetType") || CommentTargetType.AREA,
    x: formData.get("x"),
    y: formData.get("y"),
    viewportWidth: formData.get("viewportWidth"),
    viewportHeight: formData.get("viewportHeight"),
    selector: formData.get("selector") ?? undefined,
    textSnippet: formData.get("textSnippet") ?? undefined,
    isInternal: formData.get("isInternal") === "on",
  });
  if (input.targetType === CommentTargetType.ELEMENT && !input.selector) {
    redirect(`/concepts/${input.conceptId}/review?pageId=${input.pageId}&error=element-selector-missing`);
  }
  const attachment = attachmentFromForm(formData);
  if (attachment.error) {
    redirect(`/concepts/${input.conceptId}/review?pageId=${input.pageId}&error=${attachment.error}`);
  }
  const { session } = await requireConceptAccess(input.conceptId);
  const commentLimit = await checkRateLimit({
    namespace: "comment-create",
    key: `${session.workspace!.id}:${session.user.id}:${input.conceptId}`,
    limit: 60,
    windowSeconds: 60,
  });
  if (!commentLimit.allowed) {
    redirect(
      `/concepts/${input.conceptId}/review?pageId=${input.pageId}&error=${encodeURIComponent(
        rateLimitMessage(commentLimit),
      )}`,
    );
  }

  const page = await prisma.conceptPage.findFirst({
    where: { id: input.pageId, conceptId: input.conceptId, isReviewEnabled: true },
    select: { id: true, versionId: true },
  });
  if (!page) {
    redirect(`/concepts/${input.conceptId}/review?error=page-not-found`);
  }

  const comment = await prisma.$transaction(async (tx) => {
    const createdComment = await tx.comment.create({
      data: {
        conceptId: input.conceptId,
        versionId: page.versionId,
        pageId: input.pageId,
        authorId: session.user.id,
        targetType: input.targetType,
        x: input.targetType === CommentTargetType.PAGE ? null : input.x ?? 0,
        y: input.targetType === CommentTargetType.PAGE ? null : input.y ?? 0,
        viewportWidth:
          input.targetType === CommentTargetType.PAGE ? null : input.viewportWidth ?? 1,
        viewportHeight:
          input.targetType === CommentTargetType.PAGE ? null : input.viewportHeight ?? 1,
        selector:
          input.targetType === CommentTargetType.ELEMENT ? input.selector ?? null : null,
        textSnippet:
          input.targetType === CommentTargetType.ELEMENT ? input.textSnippet || null : null,
        body: input.body,
        isInternal: input.isInternal,
      },
    });

    await tx.concept.update({
      where: { id: input.conceptId },
      data: {
        commentCount: { increment: 1 },
        lastActivityAt: new Date(),
      },
    });

    await recordAuditEvent(tx, {
      workspaceId: session.workspace!.id,
      actorId: session.user.id,
      action: "comment.created",
      entityType: "Comment",
      entityId: createdComment.id,
      metadata: { conceptId: input.conceptId, pageId: input.pageId },
    });

    return createdComment;
  });

  await createMentionNotifications({
    workspaceId: session.workspace!.id,
    actorId: session.user.id,
    conceptId: input.conceptId,
    commentId: comment.id,
    body: input.body,
  });

  if (attachment.file) {
    const buffer = Buffer.from(await attachment.file.arrayBuffer());
    const storageKey = `workspaces/${session.workspace!.id}/concepts/${input.conceptId}/comments/${comment.id}/${Date.now()}-${attachment.file.name}`;
    await putObject({ key: storageKey, body: buffer, contentType: attachment.file.type });
    await prisma.commentAttachment.create({
      data: {
        commentId: comment.id,
        storageKey,
        filename: attachment.file.name,
        mimeType: attachment.file.type,
        sizeBytes: BigInt(attachment.file.size),
      },
    });
  }

  revalidatePath(`/concepts/${input.conceptId}/review`);
  redirect(`/concepts/${input.conceptId}/review?pageId=${input.pageId}#comment-${comment.id}`);
}

export async function createReplyAction(formData: FormData) {
  const input = replySchema.parse({
    conceptId: formData.get("conceptId"),
    commentId: formData.get("commentId"),
    body: formData.get("body"),
  });
  const { session } = await requireConceptAccess(input.conceptId);
  const replyLimit = await checkRateLimit({
    namespace: "comment-reply",
    key: `${session.workspace!.id}:${session.user.id}:${input.conceptId}`,
    limit: 60,
    windowSeconds: 60,
  });
  if (!replyLimit.allowed) {
    redirect(`/concepts/${input.conceptId}/review?error=${encodeURIComponent(rateLimitMessage(replyLimit))}`);
  }

  const comment = await prisma.comment.findFirst({
    where: { id: input.commentId, conceptId: input.conceptId },
    select: { id: true, pageId: true },
  });
  if (!comment) {
    redirect(`/concepts/${input.conceptId}/review?error=comment-not-found`);
  }

  await prisma.$transaction([
    prisma.commentReply.create({
      data: {
        commentId: input.commentId,
        authorId: session.user.id,
        body: input.body,
      },
    }),
    prisma.concept.update({
      where: { id: input.conceptId },
      data: { lastActivityAt: new Date() },
    }),
    recordAuditEvent(prisma, {
      workspaceId: session.workspace!.id,
      actorId: session.user.id,
      action: "comment.reply_created",
      entityType: "Comment",
      entityId: input.commentId,
      metadata: { conceptId: input.conceptId },
    }),
  ]);

  await createMentionNotifications({
    workspaceId: session.workspace!.id,
    actorId: session.user.id,
    conceptId: input.conceptId,
    commentId: input.commentId,
    body: input.body,
  });

  revalidatePath(`/concepts/${input.conceptId}/review`);
  redirect(`/concepts/${input.conceptId}/review?pageId=${comment.pageId ?? ""}#comment-${input.commentId}`);
}

export async function updateCommentStatusAction(formData: FormData) {
  const input = statusSchema.parse({
    conceptId: formData.get("conceptId"),
    commentId: formData.get("commentId"),
    status: formData.get("status"),
  });
  const { session } = await requireConceptAccess(input.conceptId);
  const statusLimit = await checkRateLimit({
    namespace: "comment-status",
    key: `${session.workspace!.id}:${session.user.id}:${input.conceptId}`,
    limit: 120,
    windowSeconds: 60,
  });
  if (!statusLimit.allowed) {
    redirect(`/concepts/${input.conceptId}/review?error=${encodeURIComponent(rateLimitMessage(statusLimit))}`);
  }

  if (
    session.membership?.role !== WorkspaceRole.OWNER &&
    session.membership?.role !== WorkspaceRole.ADMIN
  ) {
    redirect(`/concepts/${input.conceptId}/review?error=forbidden`);
  }

  const comment = await prisma.comment.findFirst({
    where: { id: input.commentId, conceptId: input.conceptId },
    select: { id: true, pageId: true, status: true },
  });
  if (!comment) {
    redirect(`/concepts/${input.conceptId}/review?error=comment-not-found`);
  }

  await prisma.$transaction([
    prisma.comment.update({
      where: { id: input.commentId },
      data: { status: input.status },
    }),
    prisma.concept.update({
      where: { id: input.conceptId },
      data: { lastActivityAt: new Date() },
    }),
    recordAuditEvent(prisma, {
      workspaceId: session.workspace!.id,
      actorId: session.user.id,
      action: "comment.status_updated",
      entityType: "Comment",
      entityId: input.commentId,
      metadata: { from: comment.status, to: input.status, conceptId: input.conceptId },
    }),
  ]);

  revalidatePath(`/concepts/${input.conceptId}/review`);
  redirect(`/concepts/${input.conceptId}/review?pageId=${comment.pageId ?? ""}#comment-${input.commentId}`);
}
