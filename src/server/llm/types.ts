import type { IngestionScanResult } from "@/features/ingestion/scanner";

export type NavigationPagePlan = {
  path: string;
  label: string;
  description: string;
  group?: string | null;
};

export type NavigationTheme = {
  accentColor: string | null;
  tone: string | null;
};

export type NavigationPlan = {
  entryFile: string;
  pages: NavigationPagePlan[];
  warnings: string[];
  conceptSummary?: string | null;
  theme?: NavigationTheme | null;
};

export type NavigationPlanningResult = {
  plan: NavigationPlan;
  provider: "codex-sdk" | "deterministic";
  model: string | null;
  codexThreadId: string | null;
  usedFallback: boolean;
  error: { message: string; code: string } | null;
  startedAt: Date;
  completedAt: Date;
};

export type NavigationPlanner = {
  planNavigation(scan: IngestionScanResult): Promise<NavigationPlanningResult>;
};
