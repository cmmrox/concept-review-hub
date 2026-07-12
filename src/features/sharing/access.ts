import "server-only";

import { cookies } from "next/headers";

import { hashToken } from "@/features/auth/session";
import { prisma } from "@/lib/prisma";

export function shareUnlockCookieName(shareLinkId: string) {
  return `crh_share_${shareLinkId}`;
}

export function shareUnlockValue(shareLinkId: string, token: string) {
  return hashToken(`share:${shareLinkId}:${token}`);
}

export async function findValidShareLink(token: string) {
  const shareLink = await prisma.shareLink.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      concept: {
        select: { id: true, title: true, workspaceId: true },
      },
      version: {
        include: {
          pages: {
            where: { isReviewEnabled: true },
            orderBy: [{ sortOrder: "asc" }, { path: "asc" }],
          },
        },
      },
    },
  });

  if (!shareLink || shareLink.revokedAt || (shareLink.expiresAt && shareLink.expiresAt <= new Date())) {
    return null;
  }

  return shareLink;
}

export async function isShareUnlocked(shareLinkId: string, token: string) {
  const cookieStore = await cookies();
  return cookieStore.get(shareUnlockCookieName(shareLinkId))?.value === shareUnlockValue(shareLinkId, token);
}
