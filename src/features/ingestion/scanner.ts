import "server-only";

import path from "node:path";
import { promisify } from "node:util";
import * as cheerio from "cheerio";
import yauzl from "yauzl";

import { isAllowedPrototypePath, isIgnoredPrototypePath } from "@/features/ingestion/upload-policy";
import { resolvePageDisplayName } from "@/lib/friendly-page-name";
import type { NavigationPagePlan } from "@/server/llm/types";

type ZipEntry = {
  path: string;
  data: Buffer;
  sizeBytes: number;
};

export type HtmlPageScan = {
  path: string;
  title: string | null;
  links: string[];
  headings: string[];
  metaDescription: string | null;
  excerpt: string | null;
};

export type IngestionScanResult = {
  files: ZipEntry[];
  htmlPages: HtmlPageScan[];
  brokenLinks: Array<{ from: string; href: string }>;
  orphanPages: string[];
  entryCandidate: string | null;
  generatedReviewIndex: boolean;
  warnings: string[];
  navigationPlan: {
    entryFile: string;
    pages: NavigationPagePlan[];
    warnings: string[];
  };
};

const openZipFromBuffer = promisify<Buffer, yauzl.Options, yauzl.ZipFile>(yauzl.fromBuffer);

function normalizeZipPath(rawPath: string) {
  const normalized = path.posix.normalize(rawPath.replaceAll("\\", "/"));
  if (
    normalized.startsWith("../") ||
    normalized.includes("/../") ||
    path.posix.isAbsolute(normalized)
  ) {
    throw new Error(`Unsafe ZIP path rejected: ${rawPath}`);
  }
  return normalized;
}

function isDirectoryPath(filePath: string) {
  return filePath.endsWith("/");
}

function isHtmlPath(filePath: string) {
  return /\.(html|htm)$/i.test(filePath);
}

function normalizeHref(fromPath: string, href: string) {
  const trimmed = href.trim();
  if (
    !trimmed ||
    trimmed.startsWith("#") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("tel:") ||
    /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ||
    trimmed.startsWith("data:")
  ) {
    return null;
  }

  const withoutHash = trimmed.split("#")[0]?.split("?")[0] ?? "";
  if (!withoutHash || withoutHash === "/") {
    return null;
  }

  const baseDir = path.posix.dirname(fromPath);
  const resolved = withoutHash.startsWith("/")
    ? path.posix.normalize(withoutHash.slice(1))
    : path.posix.normalize(path.posix.join(baseDir, withoutHash));
  if (!isHtmlPath(resolved)) {
    return null;
  }
  return resolved;
}

function pageSummaryFallback(label: string, headings: string[], excerpt: string | null) {
  const detail = headings[0] ?? excerpt;
  return detail ? `${label}: ${detail}` : `An overview of the ${label} screen.`;
}

function extractHeadings($: cheerio.CheerioAPI) {
  const headings: string[] = [];
  $("h1, h2").each((_, element) => {
    const text = $(element).text().trim().replace(/\s+/g, " ");
    if (text) headings.push(text);
  });
  return headings.slice(0, 5);
}

function extractExcerpt($: cheerio.CheerioAPI) {
  const clone = $("body").clone();
  clone.find("script, style, noscript, nav, footer").remove();
  const text = clone.text().trim().replace(/\s+/g, " ");
  if (!text) return null;
  return text.length > 300 ? `${text.slice(0, 300).trimEnd()}...` : text;
}

function parseHtmlPage(filePath: string, data: Buffer): HtmlPageScan {
  const $ = cheerio.load(data.toString("utf8"));
  const title = $("title").first().text().trim() || $("h1").first().text().trim() || null;
  const links = new Set<string>();
  $("a[href]").each((_, element) => {
    const href = $(element).attr("href");
    if (!href) return;
    const normalized = normalizeHref(filePath, href);
    if (normalized) {
      links.add(normalized);
    }
  });
  const metaDescription = $('meta[name="description"]').first().attr("content")?.trim() || null;
  return {
    path: filePath,
    title,
    links: [...links],
    headings: extractHeadings($),
    metaDescription,
    excerpt: extractExcerpt($),
  };
}

function selectEntryCandidate(htmlPaths: Set<string>) {
  const candidates = ["index.html", "home.html", "main.html", "review-index.html"];
  return candidates.find((candidate) => htmlPaths.has(candidate)) ?? [...htmlPaths].sort()[0] ?? null;
}

function reachablePages(entry: string | null, pages: HtmlPageScan[]) {
  if (!entry) return new Set<string>();
  const byPath = new Map(pages.map((page) => [page.path, page]));
  const visited = new Set<string>();
  const queue = [entry];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);
    const page = byPath.get(current);
    if (!page) continue;
    for (const link of page.links) {
      if (byPath.has(link) && !visited.has(link)) {
        queue.push(link);
      }
    }
  }

  return visited;
}

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export async function readZipEntries(buffer: Buffer) {
  const zip = await openZipFromBuffer(buffer, { lazyEntries: true, validateEntrySizes: true });
  const entries: ZipEntry[] = [];

  await new Promise<void>((resolve, reject) => {
    zip.readEntry();
    zip.on("entry", (entry) => {
      try {
        const normalizedPath = normalizeZipPath(entry.fileName);
        if (isDirectoryPath(normalizedPath)) {
          zip.readEntry();
          return;
        }
        if (isIgnoredPrototypePath(normalizedPath)) {
          zip.readEntry();
          return;
        }
        if (!isAllowedPrototypePath(normalizedPath)) {
          reject(new Error(`Blocked file type in ZIP: ${normalizedPath}`));
          return;
        }

        zip.openReadStream(entry, (streamError, stream) => {
          if (streamError || !stream) {
            reject(streamError ?? new Error(`Could not read ZIP entry: ${normalizedPath}`));
            return;
          }

          const chunks: Buffer[] = [];
          stream.on("data", (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
          stream.on("error", reject);
          stream.on("end", () => {
            entries.push({
              path: normalizedPath,
              data: Buffer.concat(chunks),
              sizeBytes: entry.uncompressedSize,
            });
            zip.readEntry();
          });
        });
      } catch (error) {
        reject(error);
      }
    });
    zip.on("end", resolve);
    zip.on("error", reject);
  });

  return entries;
}

export async function scanConceptZip(buffer: Buffer): Promise<IngestionScanResult> {
  const files = await readZipEntries(buffer);
  const htmlPages = files.filter((file) => isHtmlPath(file.path)).map((file) => parseHtmlPage(file.path, file.data));
  const htmlPaths = new Set(htmlPages.map((page) => page.path));
  const entryCandidate = selectEntryCandidate(htmlPaths);
  const warnings: string[] = [];

  if (htmlPages.length === 0) {
    warnings.push("No HTML pages were found in the uploaded ZIP.");
  }
  if (!entryCandidate) {
    warnings.push("No entry page candidate was found.");
  }

  const brokenLinks = htmlPages.flatMap((page) =>
    page.links
      .filter((link) => !htmlPaths.has(link))
      .map((href) => ({ from: page.path, href })),
  );
  if (brokenLinks.length > 0) {
    warnings.push(`${brokenLinks.length} broken internal HTML link(s) detected.`);
  }

  const reachable = reachablePages(entryCandidate, htmlPages);
  const orphanPages = htmlPages.map((page) => page.path).filter((pagePath) => !reachable.has(pagePath));
  if (orphanPages.length > 0) {
    warnings.push(`${orphanPages.length} orphan HTML page(s) detected.`);
  }

  const generatedReviewIndex =
    htmlPages.length > 0 &&
    (!entryCandidate || orphanPages.length > 0 || brokenLinks.length > 0);

  const navigationPlan = {
    entryFile: generatedReviewIndex ? "review-index.html" : (entryCandidate ?? "review-index.html"),
    pages: htmlPages.map((page) => {
      const label = resolvePageDisplayName({ title: page.title, path: page.path });
      return {
        path: page.path,
        label,
        description: pageSummaryFallback(label, page.headings, page.metaDescription ?? page.excerpt),
      };
    }),
    warnings,
  };

  return {
    files,
    htmlPages,
    brokenLinks,
    orphanPages,
    entryCandidate,
    generatedReviewIndex,
    warnings,
    navigationPlan,
  };
}
