"use server";

import { z } from "zod";

import { requireSession } from "@/features/auth/session";
import { prisma } from "@/lib/prisma";
import { enhanceReviewComment } from "@/server/llm/comment-enhancer";
import { checkRateLimit, rateLimitMessage } from "@/server/security/rate-limit";

const enhanceSchema = z.object({
  conceptId: z.string().min(1),
  pageId: z.string().min(1),
  body: z.string().trim().min(3).max(4000),
  targetType: z.enum(["PAGE", "ELEMENT"]),
  selector: z.string().trim().max(1000).nullable().optional(),
  textSnippet: z.string().trim().max(300).nullable().optional(),
});

export type EnhanceCommentResponse =
  | { ok: true; body: string; usedFallback: boolean }
  | { ok: false; error: string };

export async function enhanceCommentAction(rawInput: unknown): Promise<EnhanceCommentResponse> {
  const parsed = enhanceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: "Write at least 3 characters before enhancing." };
  }
  const input = parsed.data;

  const session = await requireSession();
  if (!session.workspace) {
    return { ok: false, error: "You need an active workspace to enhance comments." };
  }

  const concept = await prisma.concept.findFirst({
    where: { id: input.conceptId, workspaceId: session.workspace.id },
    select: { id: true, title: true },
  });
  if (!concept) {
    return { ok: false, error: "Concept not found." };
  }

  const limit = await checkRateLimit({
    namespace: "comment-enhance",
    key: `${session.workspace.id}:${session.user.id}`,
    limit: 20,
    windowSeconds: 60,
  });
  if (!limit.allowed) {
    return { ok: false, error: rateLimitMessage(limit) };
  }

  const page = await prisma.conceptPage.findFirst({
    where: { id: input.pageId, conceptId: input.conceptId },
    select: { title: true, displayName: true, path: true },
  });

  try {
    const result = await enhanceReviewComment({
      body: input.body,
      conceptTitle: concept.title,
      pageTitle: page?.displayName ?? page?.title ?? page?.path ?? null,
      targetType: input.targetType,
      selector: input.selector ?? null,
      textSnippet: input.textSnippet ?? null,
    });
    return { ok: true, body: result.body, usedFallback: result.usedFallback };
  } catch {
    return { ok: false, error: "The comment could not be enhanced right now. Try again shortly." };
  }
}
