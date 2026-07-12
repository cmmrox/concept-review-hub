"use server";

import { WorkspaceRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireWorkspaceRole } from "@/features/auth/session";
import { deleteConcept } from "@/features/concepts/deletion";

const deleteConceptSchema = z.object({
  conceptId: z.string().min(1),
  confirmation: z.string().min(1),
});

export async function deleteConceptAction(formData: FormData) {
  const session = await requireWorkspaceRole([WorkspaceRole.OWNER, WorkspaceRole.ADMIN]);
  const parsed = deleteConceptSchema.safeParse({
    conceptId: formData.get("conceptId"),
    confirmation: formData.get("confirmation"),
  });

  if (!parsed.success) {
    redirect("/concepts?error=invalid-delete");
  }

  const result = await deleteConcept({
    actorId: session.user.id,
    conceptId: parsed.data.conceptId,
    confirmation: parsed.data.confirmation,
    workspaceId: session.workspace!.id,
  });
  if (!result.ok) {
    if (result.code === "confirmation-mismatch") {
      redirect(`/concepts/${parsed.data.conceptId}?error=delete-confirmation`);
    }
    redirect("/concepts?error=not-found");
  }

  redirect(`/concepts?deleted=${encodeURIComponent(result.title)}`);
}
