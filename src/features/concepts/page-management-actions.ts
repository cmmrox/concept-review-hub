"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireSession } from "@/features/auth/session";
import { configureVersionPages } from "@/features/concepts/page-review-policy";

const payloadSchema = z.object({
  conceptId: z.string().min(1),
  versionId: z.string().min(1),
  expectedRevision: z.number().int().min(0),
  pages: z
    .array(
      z.object({
        id: z.string().min(1),
        isReviewEnabled: z.boolean(),
      }),
    )
    .max(1000),
});

export type PageManagementActionState = {
  status: "idle" | "success" | "error" | "conflict";
  message: string;
  revision?: number;
};

export async function savePageConfigurationAction(
  _previousState: PageManagementActionState,
  formData: FormData,
): Promise<PageManagementActionState> {
  const rawPayload = formData.get("payload")?.toString();
  if (!rawPayload) {
    return { status: "error", message: "Page configuration is missing." };
  }

  let json: unknown;
  try {
    json = JSON.parse(rawPayload);
  } catch {
    return { status: "error", message: "Page configuration is invalid." };
  }
  const parsed = payloadSchema.safeParse(json);
  if (!parsed.success) {
    return { status: "error", message: "Page configuration is invalid." };
  }

  const session = await requireSession();
  if (!session.workspace || !session.membership) {
    return { status: "error", message: "Workspace access is required." };
  }
  const result = await configureVersionPages({
    ...parsed.data,
    actorId: session.user.id,
    role: session.membership.role,
    workspaceId: session.workspace.id,
  });
  if (!result.ok) {
    return {
      status: result.code === "conflict" ? "conflict" : "error",
      message: result.message,
    };
  }

  revalidatePath(`/concepts/${parsed.data.conceptId}`);
  revalidatePath(`/concepts/${parsed.data.conceptId}/review`);
  revalidatePath("/exports");
  return {
    status: "success",
    message: "Page order and visibility saved.",
    revision: result.revision,
  };
}
