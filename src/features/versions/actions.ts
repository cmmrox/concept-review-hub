"use server";

import { ConceptStatus } from "@prisma/client";
import { redirect } from "next/navigation";

import { recordAuditEvent } from "@/features/audit/log";
import { requireWorkspaceRole } from "@/features/auth/session";
import { processConceptIngestion } from "@/features/ingestion/processor";
import { assertZipFile } from "@/features/ingestion/upload-policy";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, rateLimitMessage } from "@/server/security/rate-limit";
import { putObject } from "@/server/storage/objects";

export async function uploadConceptVersionAction(formData: FormData) {
  const session = await requireWorkspaceRole(["OWNER", "ADMIN"]);
  const conceptId = formData.get("conceptId")?.toString();
  const file = formData.get("zipFile");

  if (!conceptId || !(file instanceof File)) {
    redirect("/concepts?error=invalid-version-upload");
  }

  const uploadLimit = await checkRateLimit({
    namespace: "concept-version-upload",
    key: `${session.workspace!.id}:${session.user.id}`,
    limit: 20,
    windowSeconds: 60 * 60,
  });
  if (!uploadLimit.allowed) {
    redirect(`/concepts/${conceptId}?error=${encodeURIComponent(rateLimitMessage(uploadLimit))}`);
  }

  const concept = await prisma.concept.findFirst({
    where: { id: conceptId, workspaceId: session.workspace!.id },
    include: {
      workspace: { select: { uploadLimitBytes: true } },
      versions: { orderBy: { versionNumber: "desc" }, take: 1 },
    },
  });
  if (!concept) {
    redirect("/concepts?error=not-found");
  }

  try {
    assertZipFile(file, Number(concept.workspace.uploadLimitBytes));
  } catch (error) {
    redirect(
      `/concepts/${conceptId}?error=${encodeURIComponent(
        error instanceof Error ? error.message : "Invalid ZIP file.",
      )}`,
    );
  }

  const nextVersionNumber = (concept.versions[0]?.versionNumber ?? 0) + 1;
  const storagePrefix = `workspaces/${session.workspace!.id}/concepts/${concept.id}/versions/v${nextVersionNumber}`;
  const originalZipKey = `${storagePrefix}/source/${file.name}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  await putObject({
    key: originalZipKey,
    body: buffer,
    contentType: file.type || "application/zip",
  });

  await prisma.$transaction(async (tx) => {
    await tx.conceptVersion.updateMany({
      where: { conceptId: concept.id },
      data: { isCurrent: false },
    });
    const createdVersion = await tx.conceptVersion.create({
      data: {
        conceptId: concept.id,
        versionNumber: nextVersionNumber,
        label: `Version ${nextVersionNumber}`,
        originalZipKey,
        storagePrefix,
        status: ConceptStatus.PROCESSING,
        isCurrent: true,
        createdById: session.user.id,
      },
    });
    await tx.concept.update({
      where: { id: concept.id },
      data: {
        originalZipKey,
        storagePrefix,
        status: ConceptStatus.PROCESSING,
        entryPage: null,
        lastActivityAt: new Date(),
      },
    });
    await tx.aiIngestionRun.create({
      data: {
        conceptId: concept.id,
        status: "QUEUED",
        deterministicReport: {
          source: "version-upload",
          versionNumber: nextVersionNumber,
          filename: file.name,
          sizeBytes: file.size,
        },
      },
    });
    await recordAuditEvent(tx, {
      workspaceId: session.workspace!.id,
      actorId: session.user.id,
      action: "concept.version_uploaded",
      entityType: "ConceptVersion",
      entityId: createdVersion.id,
      metadata: { conceptId: concept.id, versionNumber: nextVersionNumber, originalZipKey },
    });
  });

  try {
    await processConceptIngestion(concept.id);
  } catch {
    redirect(`/concepts/${concept.id}/ingestion?error=ingestion_failed`);
  }

  redirect(`/concepts/${concept.id}/ingestion?versionUploaded=1`);
}
