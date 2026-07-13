import { describe, expect, it } from "vitest";

import {
  buildIngestionNavigationPrompt,
  buildIngestionScanSummary,
} from "@/server/llm/prompts/ingestion-navigation";
import { navigationPlanSchema } from "@/server/llm/schemas/ingestion-plan";
import { DeterministicNavigationPlanner } from "@/server/llm/providers/deterministic-provider";
import { shouldFallbackFromCodexError } from "@/server/llm/codex-error-policy";
import type { IngestionScanResult } from "@/features/ingestion/scanner";

function scanFixture(): IngestionScanResult {
  return {
    files: [],
    htmlPages: [
      {
        path: "index.html",
        title: "Dashboard",
        links: ["settings.html"],
        headings: ["Dashboard"],
        metaDescription: null,
        excerpt: "Welcome to your dashboard.",
      },
      {
        path: "settings.html",
        title: "Settings",
        links: [],
        headings: ["Settings"],
        metaDescription: null,
        excerpt: "Manage your account settings.",
      },
    ],
    brokenLinks: [],
    orphanPages: [],
    entryCandidate: "index.html",
    generatedReviewIndex: false,
    warnings: [],
    navigationPlan: {
      entryFile: "index.html",
      pages: [
        {
          path: "index.html",
          label: "Dashboard",
          description: "Review page generated from index.html",
        },
        {
          path: "settings.html",
          label: "Settings",
          description: "Review page generated from settings.html",
        },
      ],
      warnings: [],
    },
  };
}

describe("ingestion navigation LLM helpers", () => {
  it("builds a sanitized scan summary without file buffers", () => {
    const summary = buildIngestionScanSummary(scanFixture());

    expect(summary.htmlPages).toEqual([
      {
        path: "index.html",
        title: "Dashboard",
        links: ["settings.html"],
        headings: ["Dashboard"],
        metaDescription: null,
        excerpt: "Welcome to your dashboard.",
      },
      {
        path: "settings.html",
        title: "Settings",
        links: [],
        headings: ["Settings"],
        metaDescription: null,
        excerpt: "Manage your account settings.",
      },
    ]);
    expect(JSON.stringify(summary)).not.toContain("data");
  });

  it("builds a prompt that requires schema-only JSON", () => {
    const prompt = buildIngestionNavigationPrompt(buildIngestionScanSummary(scanFixture()));

    expect(prompt).toContain("Return only JSON");
    expect(prompt).toContain("Do not invent files");
    expect(prompt).toContain("index.html");
  });

  it("validates the expected navigation plan shape", () => {
    const parsed = navigationPlanSchema.parse({
      entryFile: "index.html",
      pages: [{ path: "index.html", label: "Dashboard", description: "Review the dashboard flow." }],
      warnings: [],
    });

    expect(parsed.entryFile).toBe("index.html");
  });

  it("accepts the customer-facing group, concept summary, and theme fields", () => {
    const parsed = navigationPlanSchema.parse({
      entryFile: "index.html",
      pages: [
        {
          path: "index.html",
          label: "Dashboard",
          description: "Track your progress at a glance.",
          group: "Member App",
        },
      ],
      warnings: [],
      concept: { summary: "A fitness prototype for members and coaches." },
      theme: { accentColor: "#2563eb", tone: "energetic" },
    });

    expect(parsed.pages[0].group).toBe("Member App");
    expect(parsed.concept?.summary).toBe("A fitness prototype for members and coaches.");
    expect(parsed.theme?.accentColor).toBe("#2563eb");
  });

  it("rejects a non-hex accent color", () => {
    const result = navigationPlanSchema.safeParse({
      entryFile: "index.html",
      pages: [],
      warnings: [],
      theme: { accentColor: "blue" },
    });

    expect(result.success).toBe(false);
  });

  it("returns deterministic plans through the fallback provider", async () => {
    const result = await new DeterministicNavigationPlanner().planNavigation(scanFixture());

    expect(result.provider).toBe("deterministic");
    expect(result.plan.entryFile).toBe("index.html");
    expect(result.usedFallback).toBe(false);
  });

  it("falls back for recoverable Codex SDK runtime failures when auth is required", () => {
    expect(shouldFallbackFromCodexError(new Error("You've hit your usage limit."), true)).toBe(true);
    expect(
      shouldFallbackFromCodexError(
        new Error("Selected model is at capacity. Please try a different model."),
        true,
      ),
    ).toBe(true);
    expect(shouldFallbackFromCodexError(new Error("The model is overloaded."), true)).toBe(true);
    expect(shouldFallbackFromCodexError(new DOMException("Timed out", "TimeoutError"), true)).toBe(true);
    expect(shouldFallbackFromCodexError(new Error("Codex selected an unknown entry file: missing.html"), true)).toBe(
      true,
    );
  });

  it("keeps setup and authentication failures strict when auth is required", () => {
    expect(
      shouldFallbackFromCodexError(
        new Error("Unable to locate Codex CLI binaries. Ensure @openai/codex is installed."),
        true,
      ),
    ).toBe(false);
  });
});
