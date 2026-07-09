import { describe, expect, it } from "vitest";

import { renderPageThumbnailSvg } from "@/server/thumbnails/page-thumbnail";

describe("renderPageThumbnailSvg", () => {
  it("renders a valid svg document containing the escaped display name", () => {
    const svg = renderPageThumbnailSvg({ displayName: "Member Dashboard" });

    expect(svg).toMatch(/^<svg viewBox="0 0 320 200"/);
    expect(svg).toContain("Member Dashboard");
    expect(svg.trim().endsWith("</svg>")).toBe(true);
  });

  it("escapes XML-unsafe characters in the display name and summary", () => {
    const svg = renderPageThumbnailSvg({
      displayName: 'Admin <Panel> & "Tools"',
      summary: "Use <script>alert(1)</script> here",
    });

    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;script&gt;");
    expect(svg).toContain("&amp;");
    expect(svg).toContain("&quot;");
  });

  it("uses the provided accent color when it is a valid hex value", () => {
    const svg = renderPageThumbnailSvg({ displayName: "Checkout", accentColor: "#123456" });

    expect(svg).toContain("#123456");
  });

  it("falls back to a deterministic palette color for invalid accent colors", () => {
    const svg = renderPageThumbnailSvg({ displayName: "Checkout", accentColor: "not-a-color" });

    expect(svg).not.toContain("not-a-color");
    expect(svg).toMatch(/#[0-9a-fA-F]{6}/);
  });

  it("is deterministic for the same input", () => {
    const first = renderPageThumbnailSvg({ displayName: "Reports" });
    const second = renderPageThumbnailSvg({ displayName: "Reports" });

    expect(first).toBe(second);
  });

  it("renders skeleton placeholder lines when no summary is given", () => {
    const svg = renderPageThumbnailSvg({ displayName: "Reports" });

    expect(svg).toContain('fill="#e2e8f0"');
  });

  it("renders the summary text when provided instead of placeholder lines", () => {
    const svg = renderPageThumbnailSvg({ displayName: "Reports", summary: "See monthly totals." });

    expect(svg).toContain("See monthly totals.");
  });
});
