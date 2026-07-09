import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { WorkspaceRole } from "@prisma/client";

import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

export const sessionCookieName = process.env.SESSION_COOKIE_NAME ?? "crh_session";
const sessionDurationMs = 1000 * 60 * 60 * 24 * 14;
const secureCookies = env.APP_URL.startsWith("https:");

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function createRawToken() {
  return randomBytes(32).toString("base64url");
}

export async function createSession(userId: string) {
  const token = createRawToken();
  const expiresAt = new Date(Date.now() + sessionDurationMs);

  await prisma.session.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      expiresAt,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(sessionCookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies,
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(sessionCookieName)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
  cookieStore.delete(sessionCookieName);
}

export async function getCurrentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(sessionCookieName)?.value;
  if (!token) {
    return null;
  }

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
        include: {
          memberships: {
            include: { workspace: true },
            orderBy: { createdAt: "asc" },
          },
        },
      },
    },
  });

  if (!session || session.expiresAt <= new Date()) {
    if (session) {
      await prisma.session.delete({ where: { id: session.id } });
    }
    return null;
  }

  await prisma.session.update({
    where: { id: session.id },
    data: { lastUsedAt: new Date() },
  });

  const membership = session.user.memberships[0] ?? null;
  return {
    id: session.id,
    expiresAt: session.expiresAt,
    user: session.user,
    membership,
    workspace: membership?.workspace ?? null,
  };
}

export async function requireSession() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}

export async function requireWorkspaceRole(allowedRoles: WorkspaceRole[]) {
  const session = await requireSession();
  if (!session.membership || !allowedRoles.includes(session.membership.role)) {
    redirect("/concepts?error=forbidden");
  }
  return session;
}
