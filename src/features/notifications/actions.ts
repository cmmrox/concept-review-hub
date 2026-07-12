"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { tryRecordAuditEvent } from "@/features/audit/log";
import { requireSession } from "@/features/auth/session";
import { prisma } from "@/lib/prisma";

const markNotificationSchema = z.object({
  notificationId: z.string().min(1),
});

export async function markNotificationReadAction(formData: FormData) {
  const session = await requireSession();
  const parsed = markNotificationSchema.parse({
    notificationId: formData.get("notificationId"),
  });

  const updated = await prisma.notification.updateMany({
    where: {
      id: parsed.notificationId,
      userId: session.user.id,
      workspaceId: session.workspace!.id,
      readAt: null,
    },
    data: { readAt: new Date() },
  });
  if (updated.count > 0) {
    await tryRecordAuditEvent({
      workspaceId: session.workspace!.id,
      actorId: session.user.id,
      action: "notification.marked_read",
      entityType: "Notification",
      entityId: parsed.notificationId,
    });
  }

  revalidatePath("/feedback");
  redirect("/feedback");
}
