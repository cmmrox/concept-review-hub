"use server";

import { ConceptStatus } from "@prisma/client";
import { redirect } from "next/navigation";
import { nanoid } from "nanoid";

import { recordAuditEvent } from "@/features/audit/log";
import { requireWorkspaceRole } from "@/features/auth/session";
import { processConceptIngestion } from "@/features/ingestion/processor";
import { assertZipFile, uploadConceptSchema } from "@/features/ingestion/upload-policy";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, rateLimitMessage } from "@/server/security/rate-limit";
import { putObject } from "@/server/storage/objects";

function slugify(value: string) {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "concept";
}

async function uniqueConceptSlug(workspaceId: string, title: string) {
  const base = slugify(title);
  let candidate = base;
  let counter = 2;

  while (await prisma.concept.findUnique({ where: { workspaceId_slug: { workspaceId, slug: candidate } } })) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }

  return candidate;
}

function uploadError(message: string): never {
  redirect(`/concepts/upload?error=${encodeURIComponent(message)}`);
}

export async function uploadConceptAction(formData: FormData) {
  const session = await requireWorkspaceRole(["OWNER", "ADMIN"]);
  const workspaceId = session.workspace!.id;
  const uploadLimit = await checkRateLimit({
    namespace: "concept-upload",
    key: `${workspaceId}:${session.user.id}`,
    limit: 20,
    windowSeconds: 60 * 60,
  });
  if (!uploadLimit.allowed) {
    uploadError(rateLimitMessage(uploadLimit));
  }

  const parsed = uploadConceptSchema.safeParse({
    title: formData.get("title"),
  });

  if (!parsed.success) {
    uploadError(parsed.error.issues[0]?.message ?? "Invalid concept upload.");
  }

  const file = formData.get("zipFile");
  if (!(file instanceof File)) {
    uploadError("Choose a ZIP file to upload.");
  }

  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    select: { uploadLimitBytes: true },
  });

  try {
    assertZipFile(file, Number(workspace.uploadLimitBytes));
  } catch (error) {
    uploadError(error instanceof Error ? error.message : "Invalid ZIP file.");
  }

  const title = parsed.data.title;
  const conceptId = `concept_${nanoid(12)}`;
  const slug = await uniqueConceptSlug(workspaceId, title);
  const storagePrefix = `workspaces/${workspaceId}/concepts/${conceptId}`;
  const originalZipKey = `${storagePrefix}/source/${file.name}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  await putObject({
    key: originalZipKey,
    body: buffer,
    contentType: file.type || "application/zip",
  });

  const concept = await prisma.$transaction(async (tx) => {
    const createdConcept = await tx.concept.create({
      data: {
        id: conceptId,
        workspaceId,
        uploadedById: session.user.id,
        title,
        slug,
        status: ConceptStatus.PROCESSING,
        originalZipKey,
        storagePrefix,
        lastActivityAt: new Date(),
      },
    });
    await tx.conceptVersion.create({
      data: {
        conceptId: createdConcept.id,
        versionNumber: 1,
        label: "Version 1",
        originalZipKey,
        storagePrefix,
        status: ConceptStatus.PROCESSING,
        isCurrent: true,
        createdById: session.user.id,
      },
    });
    await tx.aiIngestionRun.create({
      data: {
        conceptId: createdConcept.id,
        status: "QUEUED",
        deterministicReport: {
          source: "upload",
          filename: file.name,
          sizeBytes: file.size,
        },
      },
    });
    await recordAuditEvent(tx, {
      workspaceId,
      actorId: session.user.id,
      action: "concept.uploaded",
      entityType: "concept",
      entityId: createdConcept.id,
      metadata: {
        filename: file.name,
        sizeBytes: file.size,
        originalZipKey,
      },
    });
    return createdConcept;
  });

  try {
    await processConceptIngestion(concept.id);
  } catch {
    redirect(`/concepts/${concept.id}/ingestion?error=ingestion_failed`);
  }

  redirect(`/concepts/${concept.id}?uploaded=1`);
}
