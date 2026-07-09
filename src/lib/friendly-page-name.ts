function basename(filePath: string) {
  const index = filePath.lastIndexOf("/");
  return index === -1 ? filePath : filePath.slice(index + 1);
}

function dirname(filePath: string) {
  const index = filePath.lastIndexOf("/");
  return index === -1 ? "." : filePath.slice(0, index);
}

/** Strips trailing tool-generated suffixes like ".dc" or ".v2" left over after the html extension is removed. */
function stripTechnicalSuffix(name: string) {
  return name.replace(/\.[a-z0-9]{1,3}$/i, "");
}

function titleCase(raw: string) {
  return raw
    .split(/[-_.\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/**
 * Derives a customer-safe screen name from a raw prototype file path, e.g.
 * "Jymly Admin Mobile.dc.html" -> "Jymly Admin Mobile". Used as the last-resort
 * fallback when no AI-generated or scanner-derived label is available, so a
 * technical filename never reaches a customer-facing surface.
 */
export function deriveFriendlyPageName(filePath: string): string {
  const base = basename(filePath).replace(/\.(html?|htm)$/i, "");
  const cleaned = stripTechnicalSuffix(base);

  if (cleaned.toLowerCase() === "index") {
    const dir = dirname(filePath);
    if (dir === ".") return "Home";
    return `${titleCase(stripTechnicalSuffix(basename(dir)))} Home`;
  }

  return titleCase(cleaned) || "Untitled Page";
}

/** A page's own <title> is a usable name signal unless it is itself a bare filename. */
export function isUsablePageTitle(title: string | null | undefined): title is string {
  if (!title) return false;
  const trimmed = title.trim();
  return trimmed.length > 0 && !/\.html?$/i.test(trimmed);
}

/**
 * Resolves the best available customer-facing name for a page: an explicit
 * displayName (set by the AI/deterministic ingestion plan) first, then the
 * page's own HTML <title> if it looks like real content, then a name derived
 * from the file path. Never returns a raw technical filename.
 */
export function resolvePageDisplayName(page: {
  displayName?: string | null;
  title?: string | null;
  path: string;
}): string {
  if (page.displayName && page.displayName.trim()) {
    return page.displayName.trim();
  }
  if (isUsablePageTitle(page.title)) {
    return page.title.trim();
  }
  return deriveFriendlyPageName(page.path);
}
