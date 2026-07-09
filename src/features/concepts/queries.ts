import "server-only";

import type { ConceptStatus } from "@prisma/client";

import { prisma } from "@/lib/prisma";

export async function listWorkspaceConcepts({
  workspaceId,
  query,
  status,
}: {
  workspaceId: string;
  query?: string;
  status?: ConceptStatus | "ALL";
}) {
  return prisma.concept.findMany({
    where: {
      workspaceId,
      ...(status && status !== "ALL" ? { status } : {}),
      ...(query
        ? {
            OR: [
              { title: { contains: query, mode: "insensitive" } },
              { entryPage: { contains: query, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ lastActivityAt: "desc" }, { createdAt: "desc" }],
    take: 50,
  });
}

