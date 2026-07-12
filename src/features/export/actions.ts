"use server";

import { ExportStatus, WorkspaceRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { z } from "zod";

import { recordAuditEvent } from "@/features/audit/log";
import { requireWorkspaceRole } from "@/features/auth/session";
import { buildConceptExport, exportSchemaVersion, type ExportOptions } from "@/features/export/builder";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, rateLimitMessage } from "@/server/security/rate-limit";
import { putObject } from "@/server/storage/objects";

const exportSchema = z.object({
  conceptId: z.string().min(1),
  includeAttachments: z.coerce.boolean().default(false),
  includeIngestion: z.coerce.boolean().default(false),
  includeLinks: z.coerce.boolean().default(false),
  includeShareLinks: z.coerce.boolean().default(false),
});

export async function generateExportAction(formData: FormData) {
  const session = await requireWorkspaceRole([WorkspaceRole.OWNER, WorkspaceRole.ADMIN]);
  const limit = await checkRateLimit({
    namespace: "export-generate",
    key: `${session.workspace!.id}:${session.user.id}`,
    limit: 20,
    windowSeconds: 60 * 60,
  });
  if (!limit.allowed) {
    redirect(`/exports?error=${encodeURIComponent(rateLimitMessage(limit))}`);
  }

  const parsed = exportSchema.parse({
    conceptId: formData.get("conceptId"),
    includeAttachments: formData.get("includeAttachments") === "on",
    includeIngestion: formData.get("includeIngestion") === "on",
    includeLinks: formData.get("includeLinks") === "on",
    includeShareLinks: formData.get("includeShareLinks") === "on",
  });

  const options: ExportOptions = {
    includeAttachments: parsed.includeAttachments,
    includeIngestion: parsed.includeIngestion,
    includeLinks: parsed.includeLinks,
    includeShareLinks: parsed.includeShareLinks,
  };

  const exportRecord = await prisma.exportRecord.create({
    data: {
      workspaceId: session.workspace!.id,
      conceptId: parsed.conceptId,
      createdById: session.user.id,
      status: ExportStatus.RUNNING,
      schemaVersion: exportSchemaVersion,
      summary: { options },
    },
  });

  try {
    const payload = await buildConceptExport({
      conceptId: parsed.conceptId,
      workspaceId: session.workspace!.id,
      options,
    });

    if (!payload) {
      throw new Error("Concept not found.");
    }

    const storageKey = `workspaces/${session.workspace!.id}/exports/${exportRecord.id}.json`;
    const body = Buffer.from(JSON.stringify(payload, null, 2));
    await putObject({ key: storageKey, body, contentType: "application/json; charset=utf-8" });

    await prisma.$transaction([
      prisma.exportRecord.update({
        where: { id: exportRecord.id },
        data: {
          status: ExportStatus.COMPLETED,
          storageKey,
          completedAt: new Date(),
          summary: {
            options,
            conceptCount: payload.concepts.length,
            pageCount: payload.concepts.reduce((count, concept) => count + concept.pages.length, 0),
            commentCount: payload.concepts.reduce(
              (count, concept) => count + concept.comments.length,
              0,
            ),
          },
        },
      }),
      recordAuditEvent(prisma, {
        workspaceId: session.workspace!.id,
        actorId: session.user.id,
        action: "export.completed",
        entityType: "ExportRecord",
        entityId: exportRecord.id,
        metadata: { conceptId: parsed.conceptId, options },
      }),
    ]);
  } catch (error) {
    await prisma.exportRecord.update({
      where: { id: exportRecord.id },
      data: {
        status: ExportStatus.FAILED,
        completedAt: new Date(),
        summary: {
          options,
          error: error instanceof Error ? error.message : "Unknown export error.",
        },
      },
    });
  }

  redirect(`/exports?exportId=${exportRecord.id}`);
}
