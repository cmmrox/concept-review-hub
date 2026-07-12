import { NextResponse } from "next/server";
import { WorkspaceRole } from "@prisma/client";

import { tryRecordAuditEvent } from "@/features/audit/log";
import { requireWorkspaceRole } from "@/features/auth/session";
import { prisma } from "@/lib/prisma";
import { getObjectBufferIfExists } from "@/server/storage/objects";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ exportId: string }> },
) {
  const [{ exportId }, session] = await Promise.all([
    params,
    requireWorkspaceRole([WorkspaceRole.OWNER, WorkspaceRole.ADMIN]),
  ]);

  const exportRecord = await prisma.exportRecord.findFirst({
    where: {
      id: exportId,
      workspaceId: session.workspace!.id,
      status: "COMPLETED",
      storageKey: { not: null },
    },
    select: { id: true, conceptId: true, storageKey: true },
  });

  if (!exportRecord?.storageKey) {
    return new NextResponse("Not found", { status: 404 });
  }

  const body = await getObjectBufferIfExists(exportRecord.storageKey);
  if (!body) {
    return new NextResponse("Not found", { status: 404 });
  }

  await tryRecordAuditEvent({
    workspaceId: session.workspace!.id,
    actorId: session.user.id,
    action: "export.downloaded",
    entityType: "ExportRecord",
    entityId: exportRecord.id,
    metadata: { conceptId: exportRecord.conceptId },
  });

  return new NextResponse(body, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="concept-review-export-${exportRecord.id}.json"`,
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
