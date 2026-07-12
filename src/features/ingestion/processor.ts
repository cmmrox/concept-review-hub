import "server-only";

import { ConceptStatus, IngestionStatus, Prisma } from "@prisma/client";

import { recordAuditEvent } from "@/features/audit/log";
import { scanConceptZip } from "@/features/ingestion/scanner";
import { renderThemedReviewIndex } from "@/features/ingestion/review-index-template";
import { thumbnailPathFor } from "@/features/ingestion/thumbnail-paths";
import { prisma } from "@/lib/prisma";
import { ingestionNavigationPromptVersion } from "@/server/llm/prompts/ingestion-navigation";
import { planConceptNavigation } from "@/server/llm/navigation-planner";
import type { NavigationPagePlan } from "@/server/llm/types";
import { getObjectBuffer, putObject } from "@/server/storage/objects";
import { renderPageThumbnailSvg } from "@/server/thumbnails/page-thumbnail";

export async function processConceptIngestion(conceptId: string) {
  const concept = await prisma.concept.findUnique({
    where: { id: conceptId },
    include: {
      aiIngestionRuns: { orderBy: { createdAt: "desc" }, take: 1 },
      versions: { where: { isCurrent: true }, take: 1 },
    },
  });

  if (!concept?.originalZipKey) {
    throw new Error(`Concept ${conceptId} does not have an original ZIP key.`);
  }

  const run =
    concept.aiIngestionRuns[0] ??
    (await prisma.aiIngestionRun.create({
      data: { conceptId, status: IngestionStatus.QUEUED },
    }));

  await prisma.aiIngestionRun.update({
    where: { id: run.id },
    data: { status: IngestionStatus.RUNNING, startedAt: new Date() },
  });

  try {
    const currentVersion =
      concept.versions[0] ??
      (await prisma.conceptVersion.create({
        data: {
          conceptId,
          versionNumber: 1,
          label: "Version 1",
          originalZipKey: concept.originalZipKey,
          storagePrefix: concept.storagePrefix,
          status: ConceptStatus.PROCESSING,
          isCurrent: true,
          createdById: concept.uploadedById,
        },
    }));
    const zipBuffer = await getObjectBuffer(currentVersion.originalZipKey);
    const scan = await scanConceptZip(zipBuffer);
    const navigationPlanning = await planConceptNavigation(scan);

    const planPageByPath = new Map(navigationPlanning.plan.pages.map((page) => [page.path, page]));
    const fallbackPageByPath = new Map(scan.navigationPlan.pages.map((page) => [page.path, page]));
    const resolvedPagePlan = (pagePath: string): NavigationPagePlan =>
      planPageByPath.get(pagePath) ??
      fallbackPageByPath.get(pagePath) ?? {
        path: pagePath,
        label: pagePath,
        description: `An overview of the ${pagePath} screen.`,
      };
    const accentColor = navigationPlanning.plan.theme?.accentColor ?? null;

    const pageBundles = scan.htmlPages.map((page) => {
      const plan = resolvedPagePlan(page.path);
      const thumbnailSvg = renderPageThumbnailSvg({
        displayName: plan.label,
        summary: plan.description,
        group: plan.group,
        accentColor,
      });
      return {
        page,
        plan,
        thumbnailSvg,
        thumbnailPath: thumbnailPathFor(page.path),
        thumbnailStorageKey: `${currentVersion.storagePrefix}/thumbnails/${page.path}.svg`,
      };
    });

    const storedFiles: Array<{
      path: string;
      storageKey: string;
      sizeBytes: number;
      mimeType: string;
    }> = [];
    for (const file of scan.files) {
      const mimeType = contentTypeFor(file.path);
      const storageKey = `${currentVersion.storagePrefix}/files/${file.path}`;
      await putObject({
        key: storageKey,
        body: file.data,
        contentType: mimeType,
      });
      storedFiles.push({
        path: file.path,
        storageKey,
        sizeBytes: file.sizeBytes,
        mimeType,
      });
    }

    for (const bundle of pageBundles) {
      await putObject({
        key: bundle.thumbnailStorageKey,
        body: Buffer.from(bundle.thumbnailSvg, "utf8"),
        contentType: "image/svg+xml",
      });
    }

    const reviewIndexHtml = scan.generatedReviewIndex
      ? renderThemedReviewIndex({
          conceptTitle: concept.title,
          conceptSummary: navigationPlanning.plan.conceptSummary ?? null,
          accentColor,
          pages: pageBundles.map((bundle) => ({
            path: bundle.page.path,
            label: bundle.plan.label,
            description: bundle.plan.description,
            group: bundle.plan.group ?? null,
            thumbnailSvg: bundle.thumbnailSvg,
          })),
        })
      : null;

    const reviewIndexFile = reviewIndexHtml
      ? {
          path: "review-index.html",
          storageKey: `${currentVersion.storagePrefix}/files/review-index.html`,
          sizeBytes: reviewIndexHtml.byteLength,
          mimeType: "text/html; charset=utf-8",
        }
      : null;
    if (reviewIndexFile && reviewIndexHtml) {
      await putObject({
        key: reviewIndexFile.storageKey,
        body: reviewIndexHtml,
        contentType: reviewIndexFile.mimeType,
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.conceptFile.deleteMany({ where: { conceptId, versionId: currentVersion.id } });
      await tx.conceptLink.deleteMany({ where: { conceptId, versionId: currentVersion.id } });
      await tx.conceptPage.deleteMany({ where: { conceptId, versionId: currentVersion.id } });

      for (const file of storedFiles) {
        await tx.conceptFile.create({
          data: {
            conceptId,
            versionId: currentVersion.id,
            path: file.path,
            storageKey: file.storageKey,
            sizeBytes: BigInt(file.sizeBytes),
            mimeType: file.mimeType,
          },
        });
      }

      if (reviewIndexFile) {
        await tx.conceptFile.create({
          data: {
            conceptId,
            versionId: currentVersion.id,
            path: reviewIndexFile.path,
            storageKey: reviewIndexFile.storageKey,
            sizeBytes: BigInt(reviewIndexFile.sizeBytes),
            mimeType: reviewIndexFile.mimeType,
          },
        });
      }

      for (const bundle of pageBundles) {
        await tx.conceptFile.create({
          data: {
            conceptId,
            versionId: currentVersion.id,
            path: bundle.thumbnailPath,
            storageKey: bundle.thumbnailStorageKey,
            sizeBytes: BigInt(Buffer.byteLength(bundle.thumbnailSvg, "utf8")),
            mimeType: "image/svg+xml",
          },
        });
      }

      const pageIdByPath = new Map<string, string>();
      for (const [index, bundle] of pageBundles.entries()) {
        const createdPage = await tx.conceptPage.create({
          data: {
            conceptId,
            versionId: currentVersion.id,
            path: bundle.page.path,
            title: bundle.page.title,
            displayName: bundle.plan.label,
            summary: bundle.plan.description,
            sortOrder: index,
            isReviewEnabled: true,
            screenshotKey: bundle.thumbnailPath,
            isEntry: !scan.generatedReviewIndex && bundle.page.path === scan.entryCandidate,
            htmlSizeBytes: BigInt(scan.files.find((file) => file.path === bundle.page.path)?.sizeBytes ?? 0),
          },
        });
        pageIdByPath.set(bundle.page.path, createdPage.id);
      }

      if (scan.generatedReviewIndex && reviewIndexHtml) {
        const createdIndex = await tx.conceptPage.create({
          data: {
            conceptId,
            versionId: currentVersion.id,
            path: "review-index.html",
            title: "Review Index",
            displayName: concept.title,
            summary: navigationPlanning.plan.conceptSummary ?? null,
            sortOrder: -1,
            isReviewEnabled: true,
            isGeneratedReviewIndex: true,
            isEntry: true,
            htmlSizeBytes: BigInt(reviewIndexHtml.byteLength),
          },
        });
        pageIdByPath.set("review-index.html", createdIndex.id);
      }

      for (const page of scan.htmlPages) {
        for (const href of page.links) {
          await tx.conceptLink.create({
            data: {
              conceptId,
              versionId: currentVersion.id,
              fromPageId: pageIdByPath.get(page.path),
              toPageId: pageIdByPath.get(href),
              href,
              isBroken: !pageIdByPath.has(href),
            },
          });
        }
      }

      const nextStatus = scan.generatedReviewIndex ? ConceptStatus.NEEDS_REVIEW : ConceptStatus.READY;
      const indexTheme = navigationPlanning.plan.theme ?? null;
      await tx.concept.update({
        where: { id: conceptId },
        data: {
          status: nextStatus,
          entryPage: navigationPlanning.plan.entryFile,
          pageCount: scan.htmlPages.length + (scan.generatedReviewIndex ? 1 : 0),
          aiSummary: navigationPlanning.plan.conceptSummary ?? null,
          indexTheme: indexTheme ?? Prisma.JsonNull,
          lastActivityAt: new Date(),
        },
      });
      await tx.conceptVersion.update({
        where: { id: currentVersion.id },
        data: {
          status: nextStatus,
          entryPage: navigationPlanning.plan.entryFile,
          pageCount: scan.htmlPages.length + (scan.generatedReviewIndex ? 1 : 0),
          aiSummary: navigationPlanning.plan.conceptSummary ?? null,
          indexTheme: indexTheme ?? Prisma.JsonNull,
        },
      });
      await tx.aiIngestionRun.update({
        where: { id: run.id },
        data: {
          status: scan.generatedReviewIndex ? IngestionStatus.NEEDS_REVIEW : IngestionStatus.COMPLETED,
          completedAt: new Date(),
          provider: navigationPlanning.provider,
          model: navigationPlanning.model,
          codexThreadId: navigationPlanning.codexThreadId,
          promptVersion: ingestionNavigationPromptVersion,
          usedFallback: navigationPlanning.usedFallback,
          llmError: navigationPlanning.error ?? Prisma.JsonNull,
          llmStartedAt: navigationPlanning.startedAt,
          llmCompletedAt: navigationPlanning.completedAt,
          deterministicReport: {
            entryCandidate: scan.entryCandidate,
            htmlPageCount: scan.htmlPages.length,
            brokenLinks: scan.brokenLinks,
            orphanPages: scan.orphanPages,
            generatedReviewIndex: scan.generatedReviewIndex,
          },
          aiPlan: navigationPlanning.plan,
          warnings: navigationPlanning.plan.warnings,
        },
      });
      await recordAuditEvent(tx, {
        workspaceId: concept.workspaceId,
        action: "concept.ingested",
        entityType: "concept",
        entityId: conceptId,
        metadata: {
          status: nextStatus,
          warnings: scan.warnings,
          generatedReviewIndex: scan.generatedReviewIndex,
        },
      });
    }, { timeout: 30_000 });

    return { ok: true as const, scan };
  } catch (error) {
    await prisma.$transaction([
      prisma.concept.update({
        where: { id: conceptId },
        data: { status: ConceptStatus.FAILED, lastActivityAt: new Date() },
      }),
      prisma.aiIngestionRun.update({
        where: { id: run.id },
        data: {
          status: IngestionStatus.FAILED,
          completedAt: new Date(),
          warnings: [error instanceof Error ? error.message : "Unknown ingestion error"],
        },
      }),
    ]);
    throw error;
  }
}

function contentTypeFor(filePath: string) {
  if (/\.html?$/i.test(filePath)) return "text/html; charset=utf-8";
  if (/\.css$/i.test(filePath)) return "text/css; charset=utf-8";
  if (/\.m?js$/i.test(filePath)) return "text/javascript; charset=utf-8";
  if (/\.json$/i.test(filePath)) return "application/json";
  if (/\.png$/i.test(filePath)) return "image/png";
  if (/\.jpe?g$/i.test(filePath)) return "image/jpeg";
  if (/\.svg$/i.test(filePath)) return "image/svg+xml";
  if (/\.webp$/i.test(filePath)) return "image/webp";
  return "application/octet-stream";
}
