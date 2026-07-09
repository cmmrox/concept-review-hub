import type { IngestionScanResult } from "@/features/ingestion/scanner";
import type { NavigationPlanner, NavigationPlanningResult } from "@/server/llm/types";

export class DeterministicNavigationPlanner implements NavigationPlanner {
  async planNavigation(scan: IngestionScanResult): Promise<NavigationPlanningResult> {
    const now = new Date();
    return {
      plan: scan.navigationPlan,
      provider: "deterministic",
      model: null,
      codexThreadId: null,
      usedFallback: false,
      error: null,
      startedAt: now,
      completedAt: now,
    };
  }
}
