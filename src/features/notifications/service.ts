import "server-only";

import { env } from "@/lib/env";
import { sendMail } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";

const mentionPattern = /@([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;

export function extractMentionedEmails(body: string) {
  return Array.from(body.matchAll(mentionPattern), (match) => match[1].toLowerCase());
}

export async function createMentionNotifications({
  workspaceId,
  actorId,
  conceptId,
  commentId,
  body,
}: {
  workspaceId: string;
  actorId: string;
  conceptId: string;
  commentId: string;
  body: string;
}) {
  const emails = [...new Set(extractMentionedEmails(body))];
  if (emails.length === 0) {
    return;
  }

  const mentionedMembers = await prisma.workspaceMember.findMany({
    where: {
      workspaceId,
      user: { email: { in: emails } },
    },
    include: { user: true },
  });

  for (const member of mentionedMembers) {
    if (member.userId === actorId) {
      continue;
    }
    await prisma.notification.create({
      data: {
        workspaceId,
        userId: member.userId,
        actorId,
        conceptId,
        commentId,
        type: "mention",
        title: "You were mentioned in feedback",
        body,
      },
    });

    await sendMail({
      to: member.user.email,
      subject: "You were mentioned in Concept Review Hub",
      text: [
        "You were mentioned in feedback.",
        "",
        body,
        "",
        `Open feedback: ${env.APP_URL}/feedback?q=${commentId}`,
      ].join("\n"),
    }).catch((error: unknown) => {
      console.error("Mention email failed", error);
    });
  }
}
