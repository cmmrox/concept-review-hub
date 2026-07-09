import "server-only";

import type { IngestionScanResult } from "@/features/ingestion/scanner";
import { env } from "@/lib/env";
import { codexErrorPayload, shouldFallbackFromCodexError } from "@/server/llm/codex-error-policy";
import { DeterministicNavigationPlanner } from "@/server/llm/providers/deterministic-provider";
import type { NavigationPlanningResult } from "@/server/llm/types";

export async function planConceptNavigation(scan: IngestionScanResult): Promise<NavigationPlanningResult> {
  if (env.LLM_PROVIDER === "deterministic") {
    return new DeterministicNavigationPlanner().planNavigation(scan);
  }

  try {
    const { CodexSdkNavigationPlanner } = await import("@/server/llm/providers/codex-sdk-provider");
    return await new CodexSdkNavigationPlanner().planNavigation(scan);
  } catch (error) {
    if (!shouldFallbackFromCodexError(error, env.CODEX_AUTH_REQUIRED)) {
      throw error;
    }

    const fallback = await new DeterministicNavigationPlanner().planNavigation(scan);
    return {
      ...fallback,
      usedFallback: true,
      error: codexErrorPayload(error),
      startedAt: fallback.startedAt,
      completedAt: new Date(),
    };
  }
}
