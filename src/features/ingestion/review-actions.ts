"use server";

import { ConceptStatus, IngestionStatus, WorkspaceRole } from "@prisma/client";
import { redirect } from "next/navigation";

import { recordAuditEvent } from "@/features/audit/log";
import { requireWorkspaceRole } from "@/features/auth/session";
import { processConceptIngestion } from "@/features/ingestion/processor";
import { prisma } from "@/lib/prisma";

export async function runIngestionAction(formData: FormData) {
  const session = await requireWorkspaceRole([WorkspaceRole.OWNER, WorkspaceRole.ADMIN]);
  const conceptId = String(formData.get("conceptId") ?? "");
  const concept = await prisma.concept.findFirst({
    where: { id: conceptId, workspaceId: session.workspace!.id },
  });

  if (!concept) {
    redirect("/concepts?error=forbidden");
  }

  let destination = `/concepts/${concept.id}/ingestion`;
  try {
    await processConceptIngestion(concept.id);
  } catch {
    destination = `/concepts/${concept.id}/ingestion?error=ingestion_failed`;
  }
  redirect(destination);
}

export async function approveReviewIndexAction(formData: FormData) {
  const session = await requireWorkspaceRole([WorkspaceRole.OWNER, WorkspaceRole.ADMIN]);
  const conceptId = String(formData.get("conceptId") ?? "");
  const concept = await prisma.concept.findFirst({
    where: { id: conceptId, workspaceId: session.workspace!.id },
    include: { aiIngestionRuns: { orderBy: { createdAt: "desc" }, take: 1 } },
  });

  if (!concept) {
    redirect("/concepts?error=forbidden");
  }

  await prisma.$transaction(async (tx) => {
    await tx.concept.update({
      where: { id: concept.id },
      data: {
        status: ConceptStatus.READY,
        entryPage: concept.entryPage ?? "review-index.html",
        lastActivityAt: new Date(),
      },
    });
    if (concept.aiIngestionRuns[0]) {
      await tx.aiIngestionRun.update({
        where: { id: concept.aiIngestionRuns[0].id },
        data: {
          status: IngestionStatus.COMPLETED,
          completedAt: new Date(),
        },
      });
    }
    await recordAuditEvent(tx, {
      workspaceId: concept.workspaceId,
      actorId: session.user.id,
      action: "concept.review_index_approved",
      entityType: "concept",
      entityId: concept.id,
      metadata: { entryPage: concept.entryPage ?? "review-index.html" },
    });
  });

  redirect(`/concepts/${concept.id}`);
}
