import "server-only";

import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

export const exportSchemaVersion = "1.2";

export type ExportOptions = {
  includeAttachments: boolean;
  includeIngestion: boolean;
  includeLinks: boolean;
  includeShareLinks: boolean;
};

type ConceptForExport = Prisma.ConceptGetPayload<{
  include: {
    files: true;
    pages: true;
    versions: true;
    links: true;
    comments: {
      include: {
        author: { select: { name: true; email: true } };
        page: { select: { path: true; title: true } };
        replies: {
          include: { author: { select: { name: true; email: true } } };
          orderBy: { createdAt: "asc" };
        };
        attachments: true;
      };
      orderBy: { createdAt: "asc" };
    };
    shareLinks: true;
    aiIngestionRuns: { orderBy: { createdAt: "desc" } };
  };
}>;

function dateValue(value: Date | null | undefined) {
  return value ? value.toISOString() : null;
}

function bigintValue(value: bigint | number | null | undefined) {
  if (value === null || value === undefined) {
    return null;
  }
  return Number(value);
}

function attachmentUrl(storageKey: string) {
  return {
    storageKey,
    note: "Resolve this storage key through the authenticated application or storage integration.",
  };
}

function commentTargetCounts(concept: ConceptForExport) {
  const counts = { PAGE: 0, AREA: 0, ELEMENT: 0 } as Record<string, number>;
  for (const comment of concept.comments) {
    counts[comment.targetType] = (counts[comment.targetType] ?? 0) + 1;
  }
  return counts;
}

function conceptToExport(concept: ConceptForExport, options: ExportOptions) {
  return {
    id: concept.id,
    title: concept.title,
    slug: concept.slug,
    description: concept.description,
    status: concept.status,
    entryPage: concept.entryPage,
    aiSummary: concept.aiSummary,
    indexTheme: concept.indexTheme,
    pageCount: concept.pageCount,
    commentCount: concept.commentCount,
    commentTargetCounts: commentTargetCounts(concept),
    createdAt: dateValue(concept.createdAt),
    updatedAt: dateValue(concept.updatedAt),
    lastActivityAt: dateValue(concept.lastActivityAt),
    files: concept.files.map((file) => ({
      id: file.id,
      path: file.path,
      mimeType: file.mimeType,
      sizeBytes: bigintValue(file.sizeBytes),
      checksum: file.checksum,
      storageKey: file.storageKey,
    })),
    pages: concept.pages.map((page) => ({
      id: page.id,
      path: page.path,
      title: page.title,
      displayName: page.displayName,
      summary: page.summary,
      versionId: page.versionId,
      sortOrder: page.sortOrder,
      isReviewEnabled: page.isReviewEnabled,
      isGeneratedReviewIndex: page.isGeneratedReviewIndex,
      isEntry: page.isEntry,
      htmlSizeBytes: bigintValue(page.htmlSizeBytes),
      screenshotKey: page.screenshotKey,
    })),
    reviewConfigurations: concept.versions.map((version) => ({
      versionId: version.id,
      versionNumber: version.versionNumber,
      label: version.label,
      isCurrent: version.isCurrent,
      pageConfigRevision: version.pageConfigRevision,
      enabledPageIds: concept.pages
        .filter((page) => page.versionId === version.id && page.isReviewEnabled)
        .sort((left, right) => left.sortOrder - right.sortOrder || left.path.localeCompare(right.path))
        .map((page) => page.id),
    })),
    links: options.includeLinks
      ? concept.links.map((link) => ({
          id: link.id,
          fromPageId: link.fromPageId,
          toPageId: link.toPageId,
          href: link.href,
          isBroken: link.isBroken,
        }))
      : [],
    comments: concept.comments.map((comment) => ({
      id: comment.id,
      pageId: comment.pageId,
      pagePath: comment.page?.path ?? null,
      author: comment.author
        ? { name: comment.author.name, email: comment.author.email }
        : { name: "Guest or deleted user", email: null },
      target: {
        type: comment.targetType,
        selector: comment.selector,
        textSnippet: comment.textSnippet,
        x: comment.x,
        y: comment.y,
        viewportWidth: comment.viewportWidth,
        viewportHeight: comment.viewportHeight,
        scrollX: comment.scrollX,
        scrollY: comment.scrollY,
      },
      body: comment.body,
      status: comment.status,
      isInternal: comment.isInternal,
      createdAt: dateValue(comment.createdAt),
      updatedAt: dateValue(comment.updatedAt),
      replies: comment.replies.map((reply) => ({
        id: reply.id,
        author: reply.author
          ? { name: reply.author.name, email: reply.author.email }
          : { name: "Guest or deleted user", email: null },
        body: reply.body,
        isInternal: reply.isInternal,
        createdAt: dateValue(reply.createdAt),
        updatedAt: dateValue(reply.updatedAt),
      })),
      attachments: options.includeAttachments
        ? comment.attachments.map((attachment) => ({
            id: attachment.id,
            filename: attachment.filename,
            mimeType: attachment.mimeType,
            sizeBytes: bigintValue(attachment.sizeBytes),
            width: attachment.width,
            height: attachment.height,
            storage: attachmentUrl(attachment.storageKey),
          }))
        : [],
    })),
    shareLinks: options.includeShareLinks
      ? concept.shareLinks.map((shareLink) => ({
          id: shareLink.id,
          versionId: shareLink.versionId,
          permission: shareLink.permission,
          expiresAt: dateValue(shareLink.expiresAt),
          revokedAt: dateValue(shareLink.revokedAt),
          hideInternalComments: shareLink.hideInternalComments,
          passwordProtected: Boolean(shareLink.passwordHash),
          createdAt: dateValue(shareLink.createdAt),
        }))
      : [],
    ingestion: options.includeIngestion
      ? concept.aiIngestionRuns.map((run) => ({
          id: run.id,
          status: run.status,
          provider: run.provider,
          model: run.model,
          codexThreadId: run.codexThreadId,
          promptVersion: run.promptVersion,
          usedFallback: run.usedFallback,
          llmError: run.llmError,
          llmStartedAt: dateValue(run.llmStartedAt),
          llmCompletedAt: dateValue(run.llmCompletedAt),
          deterministicReport: run.deterministicReport,
          aiPlan: run.aiPlan,
          warnings: run.warnings,
          startedAt: dateValue(run.startedAt),
          completedAt: dateValue(run.completedAt),
          createdAt: dateValue(run.createdAt),
        }))
      : [],
  };
}

export async function buildConceptExport({
  conceptId,
  workspaceId,
  options,
}: {
  conceptId: string;
  workspaceId: string;
  options: ExportOptions;
}) {
  const concept = await prisma.concept.findFirst({
    where: { id: conceptId, workspaceId },
    include: {
      files: { orderBy: { path: "asc" } },
      pages: { orderBy: [{ sortOrder: "asc" }, { path: "asc" }] },
      versions: { orderBy: { versionNumber: "desc" } },
      links: { orderBy: { href: "asc" } },
      comments: {
        include: {
          author: { select: { name: true, email: true } },
          page: { select: { path: true, title: true } },
          replies: {
            include: { author: { select: { name: true, email: true } } },
            orderBy: { createdAt: "asc" },
          },
          attachments: { orderBy: { createdAt: "asc" } },
        },
        orderBy: { createdAt: "asc" },
      },
      shareLinks: { orderBy: { createdAt: "desc" } },
      aiIngestionRuns: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!concept) {
    return null;
  }

  return {
    schemaVersion: exportSchemaVersion,
    generatedAt: new Date().toISOString(),
    instructionsForClaude: [
      "This package contains reviewer feedback on an HTML prototype. Apply the feedback to improve the design.",
      "For each concept, iterate over `comments` (skip status RESOLVED, REJECTED, and ARCHIVED unless asked otherwise) and treat each comment `body` as a change request for the page identified by `pagePath`.",
      "Interpret `target.type` as follows: PAGE means the feedback applies to the whole page. AREA means it applies near the point (`target.x`, `target.y`) within the page document, whose full size at review time was `target.viewportWidth` x `target.viewportHeight` pixels. ELEMENT means it applies to the exact DOM node located by the CSS selector in `target.selector`; `target.textSnippet` is the element's visible text at review time and helps confirm you found the right node if the markup shifted.",
      "Read `replies` for clarifications or decisions that refine the original request before acting on it.",
      "Preserve page paths, comment ids, and attachment storage keys when referencing evidence, and summarize any comment you could not apply with the reason.",
    ].join(" "),
    exportScope: {
      type: "concept",
      conceptId: concept.id,
      workspaceId,
    },
    options,
    concepts: [conceptToExport(concept, options)],
  };
}
