import type { IngestionScanResult } from "@/features/ingestion/scanner";

type ScanSummaryPage = {
  path: string;
  title: string | null;
  links: string[];
  headings: string[];
  metaDescription: string | null;
  excerpt: string | null;
};

export type IngestionScanSummary = {
  entryCandidate: string | null;
  generatedReviewIndex: boolean;
  htmlPages: ScanSummaryPage[];
  brokenLinks: Array<{ from: string; href: string }>;
  orphanPages: string[];
  deterministicWarnings: string[];
  deterministicPlan: {
    entryFile: string;
    pages: Array<{ path: string; label: string; description: string }>;
    warnings: string[];
  };
};

export const ingestionNavigationPromptVersion = "ingestion-navigation-v2";

export function buildIngestionScanSummary(scan: IngestionScanResult): IngestionScanSummary {
  return {
    entryCandidate: scan.entryCandidate,
    generatedReviewIndex: scan.generatedReviewIndex,
    htmlPages: scan.htmlPages.map((page) => ({
      path: page.path,
      title: page.title,
      links: page.links.slice(0, 100),
      headings: page.headings.slice(0, 5),
      metaDescription: page.metaDescription,
      excerpt: page.excerpt,
    })),
    brokenLinks: scan.brokenLinks.slice(0, 200),
    orphanPages: scan.orphanPages.slice(0, 200),
    deterministicWarnings: scan.warnings.slice(0, 100),
    deterministicPlan: scan.navigationPlan,
  };
}

export function buildIngestionNavigationPrompt(summary: IngestionScanSummary) {
  return `You are preparing an uploaded HTML prototype ("concept") for review by non-technical customers and stakeholders. Your output will be shown directly to them, so it must read as polished, human, product copy — never as developer or file-system language.

Return only JSON that matches the provided schema. Do not include markdown.

Rules for page "label" (customer-facing screen name):
- Use only paths that appear in htmlPages, except entryFile may be "review-index.html" when generatedReviewIndex is true.
- Never include file extensions (".html"), file paths, slugs, or raw technical identifiers in a label.
- Write labels the way a product manager would name a screen for a customer deck, e.g. "Member Dashboard", "Checkout", "Coach Scheduling" — short (2-4 words), specific, title case.
- Base the label on the page's headings, title, and excerpt content when available, not just the filename.

Rules for page "description":
- One sentence, written for a customer/stakeholder, explaining what this screen is for and what they can do there.
- Do not phrase it as an instruction to "inspect" or "review" — describe the screen itself, as product copy.
- Do not invent features, data, users, or credentials that are not evidenced by the page's headings/title/excerpt.

Rules for "group" (optional):
- If pages naturally cluster into a small number of product areas (e.g. "Admin", "Mobile App", "Public Website"), assign each page a short group name so they can be organized into sections. Leave it null if grouping would not help navigation.

Rules for top-level "concept.summary" (optional):
- One or two sentences summarizing what this whole concept/product is, for a hero section on the index page. Base it only on the pages provided.

Rules for top-level "theme" (optional):
- Suggest one accentColor as a 6-digit hex string that fits the concept's apparent subject matter (e.g. a fitness brand might suggest a energetic color). Suggest a one-word "tone" (e.g. "energetic", "professional", "playful"). Leave both null if you are not confident.

Rules for "warnings":
- Preserve meaningful deterministic warnings and add concise, customer-appropriate warnings only if the flow has broken links or orphan pages (phrase these neutrally, not as bug reports).

General:
- Do not invent files, URLs, users, credentials, or implementation details anywhere in your response.

Scan summary:
${JSON.stringify(summary, null, 2)}
`;
}
