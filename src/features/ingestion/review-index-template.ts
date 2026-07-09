import { escapeHtml } from "@/features/ingestion/scanner";

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
const DEFAULT_ACCENT = "#0f766e";

export type ThemedIndexPage = {
  path: string;
  label: string;
  description: string;
  group?: string | null;
  thumbnailSvg: string;
};

export type ThemedIndexInput = {
  conceptTitle: string;
  conceptSummary?: string | null;
  accentColor?: string | null;
  pages: ThemedIndexPage[];
};

function groupPages(pages: ThemedIndexPage[]) {
  const order: string[] = [];
  const byGroup = new Map<string, ThemedIndexPage[]>();
  const ungrouped: ThemedIndexPage[] = [];

  for (const page of pages) {
    const group = page.group?.trim();
    if (!group) {
      ungrouped.push(page);
      continue;
    }
    if (!byGroup.has(group)) {
      byGroup.set(group, []);
      order.push(group);
    }
    byGroup.get(group)!.push(page);
  }

  return { order, byGroup, ungrouped };
}

function renderCard(page: ThemedIndexPage) {
  return `<a class="card" href="${escapeHtml(page.path)}">
  <div class="card-thumb">${page.thumbnailSvg}</div>
  <div class="card-body">
    <h3>${escapeHtml(page.label)}</h3>
    <p>${escapeHtml(page.description)}</p>
  </div>
</a>`;
}

function renderSection(title: string | null, pages: ThemedIndexPage[]) {
  const heading = title ? `<h2 class="section-title">${escapeHtml(title)}</h2>` : "";
  const cards = pages.map(renderCard).join("\n");
  return `<section class="section">
  ${heading}
  <div class="card-grid">
    ${cards}
  </div>
</section>`;
}

/**
 * Renders the customer-facing landing page for an uploaded concept that has no usable
 * entry page of its own. Content (labels/summaries/theme) comes from the AI navigation
 * plan (with a deterministic fallback); this function only owns trusted app-side markup,
 * so no AI-authored HTML ever reaches the page.
 */
export function renderThemedReviewIndex(input: ThemedIndexInput): Buffer {
  const accentColor =
    input.accentColor && HEX_COLOR_PATTERN.test(input.accentColor) ? input.accentColor : DEFAULT_ACCENT;
  const { order, byGroup, ungrouped } = groupPages(input.pages);

  const sections = [
    ...order.map((group) => renderSection(group, byGroup.get(group)!)),
    ungrouped.length > 0 ? renderSection(order.length > 0 ? "More screens" : null, ungrouped) : "",
  ]
    .filter(Boolean)
    .join("\n");

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(input.conceptTitle)}</title>
  <style>
    :root { --accent: ${accentColor}; }
    * { box-sizing: border-box; }
    body {
      font-family: ui-sans-serif, system-ui, sans-serif;
      margin: 0;
      background: #f8fafc;
      color: #111827;
    }
    main { max-width: 1080px; margin: 0 auto; padding: 56px 24px 72px; }
    .hero {
      border-radius: 16px;
      padding: 40px 32px;
      color: #ffffff;
      background: var(--accent);
      margin-bottom: 40px;
    }
    .hero p.eyebrow {
      margin: 0 0 8px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      font-size: 12px;
      font-weight: 600;
      opacity: 0.85;
    }
    .hero h1 { margin: 0; font-size: 32px; }
    .hero p.summary { margin: 16px 0 0; max-width: 640px; font-size: 15px; opacity: 0.92; line-height: 1.6; }
    .section { margin-bottom: 40px; }
    .section-title { font-size: 18px; font-weight: 700; margin: 0 0 16px; color: #334155; }
    .card-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: 20px;
    }
    .card {
      display: block;
      border-radius: 12px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      text-decoration: none;
      color: inherit;
      overflow: hidden;
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }
    .card:hover { transform: translateY(-2px); box-shadow: 0 12px 24px -12px rgba(15, 23, 42, 0.25); }
    .card-thumb { line-height: 0; }
    .card-thumb svg { display: block; width: 100%; height: auto; }
    .card-body { padding: 16px; }
    .card-body h3 { margin: 0 0 6px; font-size: 15px; font-weight: 700; }
    .card-body p { margin: 0; font-size: 13px; color: #64748b; line-height: 1.5; }
  </style>
</head>
<body>
  <main>
    <div class="hero">
      <p class="eyebrow">Prototype preview</p>
      <h1>${escapeHtml(input.conceptTitle)}</h1>
      ${input.conceptSummary ? `<p class="summary">${escapeHtml(input.conceptSummary)}</p>` : ""}
    </div>
    ${sections}
  </main>
</body>
</html>`;

  return Buffer.from(html);
}
