"use server";

import { hash, verify } from "@node-rs/argon2";
import { SharePermission, CommentTargetType, WorkspaceRole } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { recordAuditEvent } from "@/features/audit/log";
import { createRawToken, hashToken, requireWorkspaceRole } from "@/features/auth/session";
import {
  findValidShareLink,
  isShareUnlocked,
  shareUnlockCookieName,
  shareUnlockValue,
} from "@/features/sharing/access";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import { checkRateLimit, rateLimitMessage } from "@/server/security/rate-limit";

const createShareSchema = z.object({
  conceptId: z.string().min(1),
  permission: z.nativeEnum(SharePermission),
  expiresInDays: z.coerce.number().int().min(0).max(365).default(0),
  password: z.string().max(200).optional(),
  hideInternalComments: z.coerce.boolean().default(true),
});

const revokeShareSchema = z.object({
  conceptId: z.string().min(1),
  shareLinkId: z.string().min(1),
});

const unlockSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(1),
});

const guestCommentSchema = z.object({
  token: z.string().min(1),
  conceptId: z.string().min(1),
  pageId: z.string().min(1),
  guestName: z.string().trim().min(2).max(80),
  body: z.string().trim().min(3).max(4000),
});

const secureCookies = env.APP_URL.startsWith("https:");

export async function createShareLinkAction(formData: FormData) {
  const session = await requireWorkspaceRole([WorkspaceRole.OWNER, WorkspaceRole.ADMIN]);
  const limit = await checkRateLimit({
    namespace: "share-link-create",
    key: `${session.workspace!.id}:${session.user.id}`,
    limit: 30,
    windowSeconds: 60 * 60,
  });
  if (!limit.allowed) {
    redirect(`/concepts?error=${encodeURIComponent(rateLimitMessage(limit))}`);
  }

  const parsed = createShareSchema.parse({
    conceptId: formData.get("conceptId"),
    permission: formData.get("permission"),
    expiresInDays: formData.get("expiresInDays") || 0,
    password: formData.get("password")?.toString() || undefined,
    hideInternalComments: formData.get("hideInternalComments") === "on",
  });

  const concept = await prisma.concept.findFirst({
    where: { id: parsed.conceptId, workspaceId: session.workspace!.id },
    include: {
      versions: {
        where: { isCurrent: true },
        select: { id: true },
        take: 1,
      },
    },
  });
  const currentVersion = concept?.versions[0];
  if (!concept || !currentVersion) {
    redirect("/concepts?error=not-found");
  }

  const token = createRawToken();
  const expiresAt =
    parsed.expiresInDays > 0
      ? new Date(Date.now() + parsed.expiresInDays * 24 * 60 * 60 * 1000)
      : null;
  const passwordHash = parsed.password ? await hash(parsed.password) : null;

  await prisma.$transaction(async (tx) => {
    const shareLink = await tx.shareLink.create({
      data: {
        conceptId: concept.id,
        versionId: currentVersion.id,
        createdById: session.user.id,
        tokenHash: hashToken(token),
        permission: parsed.permission,
        expiresAt,
        passwordHash,
        hideInternalComments: parsed.hideInternalComments,
      },
    });

    await recordAuditEvent(tx, {
      workspaceId: session.workspace!.id,
      actorId: session.user.id,
      action: "share_link.created",
      entityType: "ShareLink",
      entityId: shareLink.id,
      metadata: {
        conceptId: concept.id,
        versionId: currentVersion.id,
        permission: parsed.permission,
        expiresAt,
        passwordProtected: Boolean(passwordHash),
        hideInternalComments: parsed.hideInternalComments,
      },
    });
  });

  redirect(`/concepts/${concept.id}?shareToken=${token}`);
}

export async function revokeShareLinkAction(formData: FormData) {
  const session = await requireWorkspaceRole([WorkspaceRole.OWNER, WorkspaceRole.ADMIN]);
  const parsed = revokeShareSchema.parse({
    conceptId: formData.get("conceptId"),
    shareLinkId: formData.get("shareLinkId"),
  });

  const shareLink = await prisma.shareLink.findFirst({
    where: {
      id: parsed.shareLinkId,
      conceptId: parsed.conceptId,
      concept: { workspaceId: session.workspace!.id },
    },
    select: { id: true },
  });
  if (!shareLink) {
    redirect(`/concepts/${parsed.conceptId}?error=share-not-found`);
  }

  await prisma.$transaction([
    prisma.shareLink.update({
      where: { id: shareLink.id },
      data: { revokedAt: new Date() },
    }),
    recordAuditEvent(prisma, {
      workspaceId: session.workspace!.id,
      actorId: session.user.id,
      action: "share_link.revoked",
      entityType: "ShareLink",
      entityId: shareLink.id,
      metadata: { conceptId: parsed.conceptId },
    }),
  ]);

  redirect(`/concepts/${parsed.conceptId}?revoked=1`);
}

export async function unlockShareLinkAction(formData: FormData) {
  const parsed = unlockSchema.parse({
    token: formData.get("token"),
    password: formData.get("password"),
  });
  const passwordLimit = await checkRateLimit({
    namespace: "share-password",
    key: parsed.token,
    limit: 5,
    windowSeconds: 60,
  });
  if (!passwordLimit.allowed) {
    redirect(`/share/${parsed.token}?error=${encodeURIComponent(rateLimitMessage(passwordLimit))}`);
  }

  const shareLink = await findValidShareLink(parsed.token);
  if (!shareLink || !shareLink.passwordHash) {
    redirect(`/share/${parsed.token}?error=invalid-link`);
  }

  const validPassword = await verify(shareLink.passwordHash, parsed.password);
  if (!validPassword) {
    await recordAuditEvent(prisma, {
      workspaceId: shareLink.concept.workspaceId,
      action: "share_link.password_failed",
      entityType: "ShareLink",
      entityId: shareLink.id,
      metadata: { conceptId: shareLink.conceptId },
    });
    redirect(`/share/${parsed.token}?error=invalid-password`);
  }

  const cookieStore = await cookies();
  cookieStore.set(shareUnlockCookieName(shareLink.id), shareUnlockValue(shareLink.id, parsed.token), {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies,
    path: "/",
    maxAge: 60 * 60 * 8,
  });

  await recordAuditEvent(prisma, {
    workspaceId: shareLink.concept.workspaceId,
    action: "share_link.unlocked",
    entityType: "ShareLink",
    entityId: shareLink.id,
    metadata: { conceptId: shareLink.conceptId },
  });

  revalidatePath(`/share/${parsed.token}`);
  redirect(`/share/${parsed.token}`);
}

export async function createGuestCommentAction(formData: FormData) {
  const parsed = guestCommentSchema.parse({
    token: formData.get("token"),
    conceptId: formData.get("conceptId"),
    pageId: formData.get("pageId"),
    guestName: formData.get("guestName"),
    body: formData.get("body"),
  });
  const guestCommentLimit = await checkRateLimit({
    namespace: "share-guest-comment",
    key: parsed.token,
    limit: 30,
    windowSeconds: 60,
  });
  if (!guestCommentLimit.allowed) {
    redirect(`/share/${parsed.token}?error=${encodeURIComponent(rateLimitMessage(guestCommentLimit))}`);
  }

  const shareLink = await findValidShareLink(parsed.token);
  if (!shareLink || shareLink.conceptId !== parsed.conceptId) {
    redirect(`/share/${parsed.token}?error=invalid-link`);
  }
  if (shareLink.passwordHash && !(await isShareUnlocked(shareLink.id, parsed.token))) {
    redirect(`/share/${parsed.token}?error=password-required`);
  }
  if (shareLink.permission !== SharePermission.COMMENT) {
    redirect(`/share/${parsed.token}?error=view-only`);
  }

  const page = await prisma.conceptPage.findFirst({
    where: {
      id: parsed.pageId,
      conceptId: parsed.conceptId,
      versionId: shareLink.versionId,
      isReviewEnabled: true,
    },
    select: { id: true, versionId: true },
  });
  if (!page) {
    redirect(`/share/${parsed.token}?error=page-not-found`);
  }

  const comment = await prisma.$transaction(async (tx) => {
    const created = await tx.comment.create({
      data: {
        conceptId: parsed.conceptId,
        versionId: page.versionId,
        pageId: page.id,
        authorId: null,
        targetType: CommentTargetType.PAGE,
        body: `${parsed.guestName}: ${parsed.body}`,
        isInternal: false,
      },
    });
    await tx.concept.update({
      where: { id: parsed.conceptId },
      data: { commentCount: { increment: 1 }, lastActivityAt: new Date() },
    });
    await recordAuditEvent(tx, {
      workspaceId: shareLink.concept.workspaceId,
      action: "share_link.guest_comment_created",
      entityType: "Comment",
      entityId: created.id,
      metadata: { conceptId: parsed.conceptId, shareLinkId: shareLink.id },
    });
    return created;
  });

  revalidatePath(`/share/${parsed.token}`);
  redirect(`/share/${parsed.token}?pageId=${page.id}#comment-${comment.id}`);
}
