"use server";

import { hash, verify } from "@node-rs/argon2";
import { WorkspaceRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { nanoid } from "nanoid";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { createRawToken, createSession, clearSession, hashToken } from "@/features/auth/session";
import { checkRateLimit, rateLimitMessage } from "@/server/security/rate-limit";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters."),
  email: z.string().trim().email("Enter a valid email address.").toLowerCase(),
  password: z.string().min(10, "Password must be at least 10 characters."),
  workspaceName: z.string().trim().min(2, "Workspace name must be at least 2 characters."),
});

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").toLowerCase(),
  password: z.string().min(1, "Password is required."),
});

function slugify(value: string) {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "workspace";
}

async function uniqueWorkspaceSlug(name: string) {
  const base = slugify(name);
  let candidate = `${base}-${nanoid(6)}`;
  let counter = 2;

  while (await prisma.workspace.findUnique({ where: { slug: candidate } })) {
    candidate = `${base}-${counter}-${nanoid(6)}`;
    counter += 1;
  }

  return candidate;
}

function authErrorRedirect(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

export async function registerAction(formData: FormData) {
  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    workspaceName: formData.get("workspaceName"),
  });

  if (!parsed.success) {
    authErrorRedirect("/register", parsed.error.issues[0]?.message ?? "Invalid registration.");
  }

  const { name, email, password, workspaceName } = parsed.data;
  const registrationLimit = await checkRateLimit({
    namespace: "auth-register",
    key: email,
    limit: 3,
    windowSeconds: 60,
  });
  if (!registrationLimit.allowed) {
    authErrorRedirect("/register", rateLimitMessage(registrationLimit));
  }

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    authErrorRedirect("/register", "An account with that email already exists.");
  }

  const passwordHash = await hash(password);
  const workspaceSlug = await uniqueWorkspaceSlug(workspaceName);

  const user = await prisma.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: { name, email, passwordHash },
    });
    const workspace = await tx.workspace.create({
      data: { name: workspaceName, slug: workspaceSlug },
    });
    await tx.workspaceMember.create({
      data: {
        workspaceId: workspace.id,
        userId: createdUser.id,
        role: WorkspaceRole.OWNER,
        joinedAt: new Date(),
      },
    });
    await tx.auditEvent.create({
      data: {
        workspaceId: workspace.id,
        actorId: createdUser.id,
        action: "workspace.created",
        entityType: "workspace",
        entityId: workspace.id,
        metadata: { source: "registration" },
      },
    });
    return createdUser;
  });

  await createSession(user.id);
  redirect("/concepts");
}

export async function loginAction(formData: FormData) {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    authErrorRedirect("/login", parsed.error.issues[0]?.message ?? "Invalid login.");
  }

  const loginLimit = await checkRateLimit({
    namespace: "auth-login",
    key: parsed.data.email,
    limit: 5,
    windowSeconds: 60,
  });
  if (!loginLimit.allowed) {
    authErrorRedirect("/login", rateLimitMessage(loginLimit));
  }

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (!user) {
    authErrorRedirect("/login", "Email or password is incorrect.");
  }

  const validPassword = await verify(user.passwordHash, parsed.data.password);
  if (!validPassword) {
    authErrorRedirect("/login", "Email or password is incorrect.");
  }

  await createSession(user.id);
  redirect("/concepts");
}

export async function logoutAction() {
  await clearSession();
  redirect("/login");
}

export async function createInvitationAction(formData: FormData) {
  const { requireWorkspaceRole } = await import("@/features/auth/session");
  const session = await requireWorkspaceRole([WorkspaceRole.OWNER, WorkspaceRole.ADMIN]);
  if (!session.workspace || !session.membership) {
    redirect("/login");
  }

  const schema = z.object({
    email: z.string().trim().email().toLowerCase(),
    role: z.nativeEnum(WorkspaceRole),
  });
  const parsed = schema.safeParse({
    email: formData.get("email"),
    role: formData.get("role"),
  });
  if (!parsed.success) {
    redirect("/settings?error=invalid-invite");
  }

  const token = createRawToken();
  await prisma.$transaction(async (tx) => {
    const invitation = await tx.workspaceInvitation.create({
      data: {
        workspaceId: session.workspace!.id,
        email: parsed.data.email,
        role: parsed.data.role,
        tokenHash: hashToken(token),
        createdById: session.user.id,
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
      },
    });
    await tx.auditEvent.create({
      data: {
        workspaceId: session.workspace!.id,
        actorId: session.user.id,
        action: "workspace.invitation_created",
        entityType: "workspace_invitation",
        entityId: invitation.id,
        metadata: { email: parsed.data.email, role: parsed.data.role },
      },
    });
  });

  redirect("/settings?invited=1");
}
