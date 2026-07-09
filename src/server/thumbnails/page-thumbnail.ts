import "server-only";

const CARD_WIDTH = 320;
const CARD_HEIGHT = 200;
const HEADER_HEIGHT = 56;

/** Deterministic fallback palette, used when the AI does not suggest (or suggests an invalid) accent color. */
const DEFAULT_PALETTE = [
  "#2563eb",
  "#0f766e",
  "#7c3aed",
  "#c2410c",
  "#be123c",
  "#0891b2",
  "#4d7c0f",
  "#9d174d",
];

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

export type PageThumbnailInput = {
  /** Customer-facing screen name, e.g. "Member Dashboard". */
  displayName: string;
  /** Optional one-sentence customer-facing summary. */
  summary?: string | null;
  /** Optional group/section label, e.g. "Admin". */
  group?: string | null;
  /** Optional 6-digit hex accent color. Falls back to a deterministic palette pick when absent/invalid. */
  accentColor?: string | null;
};

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function hashString(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function resolveAccentColor(input: PageThumbnailInput) {
  if (input.accentColor && HEX_COLOR_PATTERN.test(input.accentColor)) {
    return input.accentColor;
  }
  const index = hashString(input.displayName) % DEFAULT_PALETTE.length;
  return DEFAULT_PALETTE[index];
}

/** Relative luminance check so header text stays legible against any accent color. */
function readableTextColor(hexColor: string) {
  const r = parseInt(hexColor.slice(1, 3), 16);
  const g = parseInt(hexColor.slice(3, 5), 16);
  const b = parseInt(hexColor.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#111827" : "#ffffff";
}

function wrapText(text: string, maxCharsPerLine: number, maxLines: number) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxCharsPerLine && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
    if (lines.length === maxLines) {
      break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length === maxLines) {
    const lastIndex = lines.length - 1;
    const consumedWords = lines.join(" ").split(/\s+/).length;
    if (consumedWords < words.length) {
      const truncated = lines[lastIndex].slice(0, Math.max(0, maxCharsPerLine - 1)).trimEnd();
      lines[lastIndex] = `${truncated}…`;
    }
  }

  return lines;
}

function initials(displayName: string) {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/**
 * Renders a small themed "cover card" SVG for a prototype page — no browser/screenshot
 * involved. Used as a lightweight, always-available thumbnail for customer-facing surfaces.
 */
export function renderPageThumbnailSvg(input: PageThumbnailInput): string {
  const accentColor = resolveAccentColor(input);
  const headerTextColor = readableTextColor(accentColor);
  const titleLines = wrapText(input.displayName, 22, 2);
  const bodyLines = input.summary ? wrapText(input.summary, 30, 3) : [];

  const badgeText = escapeXml(initials(input.displayName));
  const groupTag = input.group
    ? `<text x="${CARD_WIDTH - 16}" y="24" text-anchor="end" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11" font-weight="600" fill="${headerTextColor}" opacity="0.85">${escapeXml(input.group)}</text>`
    : "";

  const titleTspans = titleLines
    .map((line, index) => `<tspan x="20" dy="${index === 0 ? 0 : 20}">${escapeXml(line)}</tspan>`)
    .join("");

  const bodyContent =
    bodyLines.length > 0
      ? bodyLines
          .map(
            (line, index) =>
              `<text x="20" y="${HEADER_HEIGHT + 34 + index * 18}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" fill="#64748b">${escapeXml(line)}</text>`,
          )
          .join("\n    ")
      : [0, 1, 2]
          .map(
            (index) =>
              `<rect x="20" y="${HEADER_HEIGHT + 26 + index * 18}" width="${CARD_WIDTH - 40 - index * 40}" height="8" rx="4" fill="#e2e8f0" />`,
          )
          .join("\n    ");

  return `<svg viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeXml(input.displayName)} thumbnail">
  <rect x="0" y="0" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" rx="12" fill="#ffffff" stroke="#e2e8f0" />
  <path d="M0 12 A12 12 0 0 1 12 0 H${CARD_WIDTH - 12} A12 12 0 0 1 ${CARD_WIDTH} 12 V${HEADER_HEIGHT} H0 Z" fill="${accentColor}" />
  <circle cx="32" cy="${HEADER_HEIGHT / 2}" r="14" fill="rgba(255,255,255,0.25)" />
  <text x="32" y="${HEADER_HEIGHT / 2 + 5}" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="700" fill="${headerTextColor}">${badgeText}</text>
  ${groupTag}
  <text x="20" y="${HEADER_HEIGHT + 20}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="15" font-weight="700" fill="#111827">${titleTspans}</text>
  ${bodyContent}
</svg>`;
}
