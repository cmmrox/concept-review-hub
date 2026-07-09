import { z } from "zod";

const hexColorPattern = /^#[0-9a-fA-F]{6}$/;

export const navigationPagePlanSchema = z.object({
  path: z.string().min(1),
  label: z.string().min(1).max(80),
  description: z.string().min(1).max(220),
  group: z.string().min(1).max(60).nullable().optional(),
});

export const navigationThemeSchema = z.object({
  accentColor: z.string().regex(hexColorPattern).nullable().optional(),
  tone: z.string().min(1).max(40).nullable().optional(),
});

export const navigationConceptSummarySchema = z.object({
  summary: z.string().min(1).max(280).nullable().optional(),
});

export const navigationPlanSchema = z.object({
  entryFile: z.string().min(1),
  pages: z.array(navigationPagePlanSchema).max(500),
  warnings: z.array(z.string().min(1).max(220)).max(100),
  concept: navigationConceptSummarySchema.nullable().optional(),
  theme: navigationThemeSchema.nullable().optional(),
});

export const navigationPlanJsonSchema = {
  type: "object",
  properties: {
    entryFile: { type: "string" },
    pages: {
      type: "array",
      items: {
        type: "object",
        properties: {
          path: { type: "string" },
          label: { type: "string" },
          description: { type: "string" },
          group: { type: ["string", "null"] },
        },
        required: ["path", "label", "description", "group"],
        additionalProperties: false,
      },
    },
    warnings: {
      type: "array",
      items: { type: "string" },
    },
    concept: {
      type: ["object", "null"],
      properties: {
        summary: { type: ["string", "null"] },
      },
      required: ["summary"],
      additionalProperties: false,
    },
    theme: {
      type: ["object", "null"],
      properties: {
        accentColor: { type: ["string", "null"] },
        tone: { type: ["string", "null"] },
      },
      required: ["accentColor", "tone"],
      additionalProperties: false,
    },
  },
  required: ["entryFile", "pages", "warnings", "concept", "theme"],
  additionalProperties: false,
} as const;

export type ParsedNavigationPlan = z.infer<typeof navigationPlanSchema>;
