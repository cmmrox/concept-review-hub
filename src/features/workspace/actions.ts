"use server";

import { WorkspaceRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireWorkspaceRole } from "@/features/auth/session";
import { prisma } from "@/lib/prisma";

const roleSchema = z.object({
  memberId: z.string().min(1),
  role: z.nativeEnum(WorkspaceRole),
});

const memberSchema = z.object({
  memberId: z.string().min(1),
});

const limitsSchema = z.object({
  uploadLimitMb: z.coerce.number().int().min(1).max(5120),
  storageLimitGb: z.coerce.number().int().min(1).max(10240),
});

function settingsError(message: string): never {
  redirect(`/settings?error=${encodeURIComponent(message)}`);
}

async function countOwners(workspaceId: string) {
  return prisma.workspaceMember.count({
    where: {
      workspaceId,
      role: WorkspaceRole.OWNER,
    },
  });
}

export async function updateMemberRoleAction(formData: FormData) {
  const session = await requireWorkspaceRole([WorkspaceRole.OWNER]);
  const parsed = roleSchema.safeParse({
    memberId: formData.get("memberId"),
    role: formData.get("role"),
  });

  if (!parsed.success) {
    settingsError("Invalid member role update.");
  }

  const member = await prisma.workspaceMember.findFirst({
    where: {
      id: parsed.data.memberId,
      workspaceId: session.workspace!.id,
    },
    include: { user: true },
  });

  if (!member) {
    settingsError("Member was not found.");
  }

  if (member.role === WorkspaceRole.OWNER && parsed.data.role !== WorkspaceRole.OWNER) {
    const ownerCount = await countOwners(session.workspace!.id);
    if (ownerCount <= 1) {
      settingsError("A workspace must keep at least one owner.");
    }
  }

  if (member.role === parsed.data.role) {
    redirect("/settings?memberUnchanged=1");
  }

  await prisma.$transaction(async (tx) => {
    await tx.workspaceMember.update({
      where: { id: member.id },
      data: { role: parsed.data.role },
    });
    await tx.auditEvent.create({
      data: {
        workspaceId: session.workspace!.id,
        actorId: session.user.id,
        action: "workspace.member_role_updated",
        entityType: "workspace_member",
        entityId: member.id,
        metadata: {
          memberUserId: member.userId,
          email: member.user.email,
          previousRole: member.role,
          nextRole: parsed.data.role,
        },
      },
    });
  });

  redirect("/settings?memberUpdated=1");
}

export async function removeMemberAction(formData: FormData) {
  const session = await requireWorkspaceRole([WorkspaceRole.OWNER]);
  const parsed = memberSchema.safeParse({
    memberId: formData.get("memberId"),
  });

  if (!parsed.success) {
    settingsError("Invalid member removal.");
  }

  const member = await prisma.workspaceMember.findFirst({
    where: {
      id: parsed.data.memberId,
      workspaceId: session.workspace!.id,
    },
    include: { user: true },
  });

  if (!member) {
    settingsError("Member was not found.");
  }

  if (member.role === WorkspaceRole.OWNER) {
    const ownerCount = await countOwners(session.workspace!.id);
    if (ownerCount <= 1) {
      settingsError("A workspace must keep at least one owner.");
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.workspaceMember.delete({ where: { id: member.id } });
    await tx.auditEvent.create({
      data: {
        workspaceId: session.workspace!.id,
        actorId: session.user.id,
        action: "workspace.member_removed",
        entityType: "workspace_member",
        entityId: member.id,
        metadata: {
          memberUserId: member.userId,
          email: member.user.email,
          role: member.role,
        },
      },
    });
  });

  redirect("/settings?memberRemoved=1");
}

export async function updateWorkspaceLimitsAction(formData: FormData) {
  const session = await requireWorkspaceRole([WorkspaceRole.OWNER]);
  const parsed = limitsSchema.safeParse({
    uploadLimitMb: formData.get("uploadLimitMb"),
    storageLimitGb: formData.get("storageLimitGb"),
  });

  if (!parsed.success) {
    settingsError("Invalid workspace limits.");
  }

  const uploadLimitBytes = BigInt(parsed.data.uploadLimitMb) * 1024n * 1024n;
  const storageLimitBytes = BigInt(parsed.data.storageLimitGb) * 1024n * 1024n * 1024n;

  await prisma.$transaction(async (tx) => {
    const previous = await tx.workspace.findUniqueOrThrow({
      where: { id: session.workspace!.id },
      select: { uploadLimitBytes: true, storageLimitBytes: true },
    });
    await tx.workspace.update({
      where: { id: session.workspace!.id },
      data: {
        uploadLimitBytes,
        storageLimitBytes,
      },
    });
    await tx.auditEvent.create({
      data: {
        workspaceId: session.workspace!.id,
        actorId: session.user.id,
        action: "workspace.limits_updated",
        entityType: "workspace",
        entityId: session.workspace!.id,
        metadata: {
          previousUploadLimitBytes: previous.uploadLimitBytes.toString(),
          nextUploadLimitBytes: uploadLimitBytes.toString(),
          previousStorageLimitBytes: previous.storageLimitBytes.toString(),
          nextStorageLimitBytes: storageLimitBytes.toString(),
        },
      },
    });
  });

  redirect("/settings?limitsUpdated=1");
}
