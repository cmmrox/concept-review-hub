import "server-only";

import { existsSync } from "node:fs";
import path from "node:path";
import { Codex } from "@openai/codex-sdk";

import type { IngestionScanResult } from "@/features/ingestion/scanner";
import { env } from "@/lib/env";
import { resolvePageDisplayName } from "@/lib/friendly-page-name";
import {
  buildIngestionNavigationPrompt,
  buildIngestionScanSummary,
} from "@/server/llm/prompts/ingestion-navigation";
import {
  navigationPlanJsonSchema,
  navigationPlanSchema,
  type ParsedNavigationPlan,
} from "@/server/llm/schemas/ingestion-plan";
import type { NavigationPlan, NavigationPlanner, NavigationPlanningResult } from "@/server/llm/types";

function parseJsonResponse(response: string) {
  try {
    return JSON.parse(response);
  } catch {
    const match = response.match(/\{[\s\S]*\}/);
    if (!match) {
      throw new Error("Codex response did not contain valid JSON.");
    }
    return JSON.parse(match[0]);
  }
}

function assertKnownEntry(entryFile: string, scan: IngestionScanResult) {
  const knownHtmlPaths = new Set(scan.htmlPages.map((page) => page.path));
  const canUseReviewIndex = scan.generatedReviewIndex && entryFile === "review-index.html";
  if (!knownHtmlPaths.has(entryFile) && !canUseReviewIndex) {
    throw new Error(`Codex selected an unknown entry file: ${entryFile}`);
  }
}

const hexColorPattern = /^#[0-9a-fA-F]{6}$/;

function normalizePlan(plan: ParsedNavigationPlan, scan: IngestionScanResult): NavigationPlan {
  assertKnownEntry(plan.entryFile, scan);

  const htmlPathSet = new Set(scan.htmlPages.map((page) => page.path));
  const byPath = new Map(plan.pages.filter((page) => htmlPathSet.has(page.path)).map((page) => [page.path, page]));
  for (const fallbackPage of scan.navigationPlan.pages) {
    if (!byPath.has(fallbackPage.path)) {
      byPath.set(fallbackPage.path, fallbackPage);
    }
  }

  const accentColor = plan.theme?.accentColor;

  return {
    entryFile: plan.entryFile,
    pages: scan.htmlPages.map((page) => {
      if (byPath.has(page.path)) return byPath.get(page.path)!;
      const label = resolvePageDisplayName({ title: page.title, path: page.path });
      return {
        path: page.path,
        label,
        description: `An overview of the ${label} screen.`,
      };
    }),
    warnings: [...new Set([...plan.warnings, ...scan.warnings])],
    conceptSummary: plan.concept?.summary ?? null,
    theme: {
      accentColor: accentColor && hexColorPattern.test(accentColor) ? accentColor : null,
      tone: plan.theme?.tone ?? null,
    },
  };
}

function codexEnvironment() {
  if (!env.CODEX_HOME) {
    return undefined;
  }
  return { ...process.env, CODEX_HOME: env.CODEX_HOME } as Record<string, string>;
}

function codexPathOverride() {
  if (env.CODEX_CLI_PATH) {
    return env.CODEX_CLI_PATH;
  }

  const localCodexPath = path.join(
    process.cwd(),
    "node_modules",
    ".bin",
    process.platform === "win32" ? "codex.cmd" : "codex",
  );
  return existsSync(localCodexPath) ? localCodexPath : undefined;
}

export class CodexSdkNavigationPlanner implements NavigationPlanner {
  async planNavigation(scan: IngestionScanResult): Promise<NavigationPlanningResult> {
    const startedAt = new Date();
    const abortController = new AbortController();
    const timeout = setTimeout(() => abortController.abort(), env.CODEX_TIMEOUT_MS);

    try {
      const codex = new Codex({
        codexPathOverride: codexPathOverride(),
        env: codexEnvironment(),
      });
      const thread = codex.startThread({
        model: env.CODEX_MODEL || undefined,
        sandboxMode: "read-only",
        workingDirectory: process.cwd(),
        skipGitRepoCheck: true,
        webSearchMode: "disabled",
        approvalPolicy: "never",
      });
      const prompt = buildIngestionNavigationPrompt(buildIngestionScanSummary(scan));
      const turn = await thread.run(prompt, {
        outputSchema: navigationPlanJsonSchema,
        signal: abortController.signal,
      });
      const parsed = navigationPlanSchema.parse(parseJsonResponse(turn.finalResponse));
      return {
        plan: normalizePlan(parsed, scan),
        provider: "codex-sdk",
        model: env.CODEX_MODEL || null,
        codexThreadId: thread.id,
        usedFallback: false,
        error: null,
        startedAt,
        completedAt: new Date(),
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}
