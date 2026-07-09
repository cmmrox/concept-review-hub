"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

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

  await prisma.notification.updateMany({
    where: {
      id: parsed.notificationId,
      userId: session.user.id,
      workspaceId: session.workspace!.id,
    },
    data: { readAt: new Date() },
  });

  revalidatePath("/feedback");
  redirect("/feedback");
}
