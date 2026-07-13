import { z } from "zod";

export const commentEnhancementSchema = z.object({
  improvedComment: z.string().trim().min(3).max(4000),
});

export const commentEnhancementJsonSchema = {
  type: "object",
  properties: {
    improvedComment: { type: "string" },
  },
  required: ["improvedComment"],
  additionalProperties: false,
} as const;

export type ParsedCommentEnhancement = z.infer<typeof commentEnhancementSchema>;
