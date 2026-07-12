import "server-only";

import type { Prisma, WorkspaceRole } from "@prisma/client";

import { recordAuditEvent } from "@/features/audit/log";
import { renderThemedReviewIndex } from "@/features/ingestion/review-index-template";
import { resolvePageDisplayName } from "@/lib/friendly-page-name";
import { prisma } from "@/lib/prisma";
import { getObjectBufferIfExists, putObject } from "@/server/storage/objects";

export type PageConfigurationItem = {
  id: string;
  isReviewEnabled: boolean;
};

export type NormalizedPageConfigurationItem = PageConfigurationItem & {
  sortOrder: number;
};

export type ConfigurePagesResult =
  | { ok: true; revision: number }
  | { ok: false; code: "invalid" | "not-found" | "forbidden" | "conflict"; message: string };

export function normalizePageConfiguration(
  pages: PageConfigurationItem[],
): NormalizedPageConfigurationItem[] {
  return pages.map((page, sortOrder) => ({ ...page, sortOrder }));
}

export function validatePageConfiguration(
  pages: PageConfigurationItem[],
  expectedPageIds: string[],
): string | null {
  const ids = pages.map((page) => page.id);
  if (new Set(ids).size !== ids.length) {
    return "The page list contains duplicate pages.";
  }
  if (ids.length !== expectedPageIds.length) {
    return "The page list is out of date. Reload it and try again.";
  }
  const expected = new Set(expectedPageIds);
  if (ids.some((id) => !expected.has(id))) {
    return "The page list contains a page from another version.";
  }
  if (pages.length > 0 && !pages.some((page) => page.isReviewEnabled)) {
    return "At least one page must remain enabled for review.";
  }
  return null;
}

export function selectEffectiveReviewPage<
  T extends { id: string; path: string; isReviewEnabled: boolean },
>(pages: T[], requestedPageId?: string | null, ingestionEntryPage?: string | null) {
  const enabledPages = pages.filter((page) => page.isReviewEnabled);
  return (
    enabledPages.find((page) => page.id === requestedPageId) ??
    enabledPages.find((page) => page.path === ingestionEntryPage) ??
    enabledPages[0] ??
    null
  );
}

export function enabledPageWhere(versionId: string): Prisma.ConceptPageWhereInput {
  return { versionId, isReviewEnabled: true };
}

export function selectGeneratedIndexPages<
  T extends { isReviewEnabled: boolean; isGeneratedReviewIndex: boolean },
>(orderedPages: T[]) {
  return orderedPages.filter(
    (page) => page.isReviewEnabled && !page.isGeneratedReviewIndex,
  );
}

export function isPageConfigurationChanged(
  normalized: NormalizedPageConfigurationItem[],
  currentPages: Array<{ id: string; sortOrder: number; isReviewEnabled: boolean }>,
) {
  return normalized.some((page) => {
    const current = currentPages.find((candidate) => candidate.id === page.id);
    return (
      !current ||
      current.sortOrder !== page.sortOrder ||
      current.isReviewEnabled !== page.isReviewEnabled
    );
  });
}

export async function listEnabledReviewPages(conceptId: string, versionId: string) {
  return prisma.conceptPage.findMany({
    where: { conceptId, ...enabledPageWhere(versionId) },
    include: { _count: { select: { comments: true } } },
    orderBy: [{ sortOrder: "asc" }, { path: "asc" }],
  });
}

export async function listManagementPages(conceptId: string, versionId: string) {
  return prisma.conceptPage.findMany({
    where: { conceptId, versionId },
    include: { _count: { select: { comments: true } } },
    orderBy: [{ sortOrder: "asc" }, { path: "asc" }],
  });
}

function accentColor(indexTheme: Prisma.JsonValue | null) {
  if (
    indexTheme &&
    typeof indexTheme === "object" &&
    !Array.isArray(indexTheme) &&
    typeof indexTheme.accentColor === "string"
  ) {
    return indexTheme.accentColor;
  }
  return null;
}

async function prepareGeneratedIndex({
  concept,
  version,
  orderedPages,
  nextRevision,
}: {
  concept: {
    id: string;
    title: string;
    aiSummary: string | null;
    indexTheme: Prisma.JsonValue | null;
  };
  version: { id: string; storagePrefix: string };
  orderedPages: Array<{
    id: string;
    path: string;
    title: string | null;
    displayName: string | null;
    summary: string | null;
    screenshotKey: string | null;
    isReviewEnabled: boolean;
    isGeneratedReviewIndex: boolean;
  }>;
  nextRevision: number;
}) {
  const generatedIndex = orderedPages.find((page) => page.isGeneratedReviewIndex);
  if (!generatedIndex) {
    return null;
  }

  const visiblePages = selectGeneratedIndexPages(orderedPages);
  const thumbnailPaths = visiblePages.flatMap((page) =>
    page.screenshotKey ? [page.screenshotKey] : [],
  );
  const files = await prisma.conceptFile.findMany({
    where: { conceptId: concept.id, versionId: version.id, path: { in: thumbnailPaths } },
    select: { path: true, storageKey: true },
  });
  const storageByPath = new Map(files.map((file) => [file.path, file.storageKey]));

  const pages = await Promise.all(
    visiblePages.map(async (page) => {
      const thumbnailStorageKey = page.screenshotKey
        ? storageByPath.get(page.screenshotKey)
        : undefined;
      const thumbnailBuffer = thumbnailStorageKey
        ? await getObjectBufferIfExists(thumbnailStorageKey)
        : null;
      const thumbnailSvg =
        thumbnailBuffer?.toString("utf8") ??
        '<svg viewBox="0 0 640 360" role="img" aria-label="Preview unavailable"><rect width="640" height="360" fill="#e2e8f0" /></svg>';
      return {
        path: page.path,
        label: resolvePageDisplayName(page),
        description: page.summary ?? "Open this prototype page for review.",
        thumbnailSvg,
      };
    }),
  );

  const body = renderThemedReviewIndex({
    conceptTitle: concept.title,
    conceptSummary: concept.aiSummary,
    accentColor: accentColor(concept.indexTheme),
    pages,
  });
  const storageKey = `${version.storagePrefix}/generated/review-index-r${nextRevision}.html`;
  await putObject({ key: storageKey, body, contentType: "text/html; charset=utf-8" });
  return { pageId: generatedIndex.id, path: generatedIndex.path, storageKey, sizeBytes: body.byteLength };
}

export async function configureVersionPages({
  actorId,
  conceptId,
  expectedRevision,
  pages,
  role,
  versionId,
  workspaceId,
}: {
  actorId: string;
  conceptId: string;
  expectedRevision: number;
  pages: PageConfigurationItem[];
  role: WorkspaceRole;
  versionId: string;
  workspaceId: string;
}): Promise<ConfigurePagesResult> {
  if (role !== "OWNER" && role !== "ADMIN") {
    return { ok: false, code: "forbidden", message: "Only owners and admins can manage pages." };
  }

  const version = await prisma.conceptVersion.findFirst({
    where: { id: versionId, conceptId, concept: { workspaceId } },
    include: {
      concept: { select: { id: true, title: true, aiSummary: true, indexTheme: true } },
      pages: { orderBy: [{ sortOrder: "asc" }, { path: "asc" }] },
    },
  });
  if (!version) {
    return { ok: false, code: "not-found", message: "Concept version not found." };
  }
  if (version.pageConfigRevision !== expectedRevision) {
    return { ok: false, code: "conflict", message: "These pages changed in another session. Reload and try again." };
  }

  const validationError = validatePageConfiguration(
    pages,
    version.pages.map((page) => page.id),
  );
  if (validationError) {
    return { ok: false, code: "invalid", message: validationError };
  }

  const normalized = normalizePageConfiguration(pages);
  if (!isPageConfigurationChanged(normalized, version.pages)) {
    return { ok: true, revision: expectedRevision };
  }
  const proposedById = new Map(normalized.map((page) => [page.id, page]));
  const orderedPages = version.pages
    .map((page) => ({ ...page, ...proposedById.get(page.id)! }))
    .sort((left, right) => left.sortOrder - right.sortOrder);
  const nextRevision = expectedRevision + 1;
  const generatedIndex = await prepareGeneratedIndex({
    concept: version.concept,
    version,
    orderedPages,
    nextRevision,
  });
  const enabledBefore = version.pages.filter((page) => page.isReviewEnabled).length;
  const enabledAfter = normalized.filter((page) => page.isReviewEnabled).length;
  const changedVisibility = normalized
    .filter((page) => {
      const current = version.pages.find((candidate) => candidate.id === page.id);
      return current?.isReviewEnabled !== page.isReviewEnabled;
    })
    .map((page) => ({ pageId: page.id, isReviewEnabled: page.isReviewEnabled }));

  try {
    await prisma.$transaction(async (tx) => {
      const revision = await tx.conceptVersion.updateMany({
        where: { id: versionId, pageConfigRevision: expectedRevision },
        data: { pageConfigRevision: { increment: 1 } },
      });
      if (revision.count !== 1) {
        throw new Error("PAGE_CONFIGURATION_CONFLICT");
      }
      const currentById = new Map(version.pages.map((page) => [page.id, page]));
      for (const page of normalized) {
        const current = currentById.get(page.id);
        if (
          current &&
          current.sortOrder === page.sortOrder &&
          current.isReviewEnabled === page.isReviewEnabled
        ) {
          continue;
        }
        await tx.conceptPage.update({
          where: { id: page.id },
          data: { sortOrder: page.sortOrder, isReviewEnabled: page.isReviewEnabled },
        });
      }
      if (generatedIndex) {
        await tx.conceptFile.update({
          where: {
            conceptId_versionId_path: {
              conceptId,
              versionId,
              path: generatedIndex.path,
            },
          },
          data: { storageKey: generatedIndex.storageKey, sizeBytes: BigInt(generatedIndex.sizeBytes) },
        });
      }
      await recordAuditEvent(tx, {
        workspaceId,
        actorId,
        action: "concept.pages_configured",
        entityType: "ConceptVersion",
        entityId: versionId,
        metadata: {
          conceptId,
          versionId,
          previousRevision: expectedRevision,
          revision: nextRevision,
          enabledBefore,
          enabledAfter,
          orderedPageIds: normalized.map((page) => page.id),
          changedVisibility,
        },
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "PAGE_CONFIGURATION_CONFLICT") {
      return { ok: false, code: "conflict", message: "These pages changed in another session. Reload and try again." };
    }
    throw error;
  }

  return { ok: true, revision: nextRevision };
}
