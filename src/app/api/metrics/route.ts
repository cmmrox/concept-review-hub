import { NextResponse } from "next/server";
import { IngestionStatus } from "@prisma/client";

import { requireWorkspaceRole } from "@/features/auth/session";
import { logEvent } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await requireWorkspaceRole(["OWNER", "ADMIN"]);
  const workspaceId = session.workspace!.id;
  const [queued, running, needsReview, completed, failed] = await Promise.all([
    prisma.aiIngestionRun.count({
      where: { status: IngestionStatus.QUEUED, concept: { workspaceId } },
    }),
    prisma.aiIngestionRun.count({
      where: { status: IngestionStatus.RUNNING, concept: { workspaceId } },
    }),
    prisma.aiIngestionRun.count({
      where: { status: IngestionStatus.NEEDS_REVIEW, concept: { workspaceId } },
    }),
    prisma.aiIngestionRun.count({
      where: { status: IngestionStatus.COMPLETED, concept: { workspaceId } },
    }),
    prisma.aiIngestionRun.count({
      where: { status: IngestionStatus.FAILED, concept: { workspaceId } },
    }),
  ]);
  const requestId = crypto.randomUUID();

  logEvent("info", "metrics.read", {
    requestId,
    workspaceId,
    actorId: session.user.id,
  });

  return NextResponse.json(
    {
      ok: true,
      service: "concept-review-hub",
      ingestion: {
        queued,
        running,
        needsReview,
        completed,
        failed,
      },
      timestamp: new Date().toISOString(),
    },
    {
      headers: {
        "x-request-id": requestId,
      },
    },
  );
}
