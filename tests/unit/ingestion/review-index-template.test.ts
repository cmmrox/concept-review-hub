import { describe, expect, it } from "vitest";

import { renderThemedReviewIndex } from "@/features/ingestion/review-index-template";

describe("renderThemedReviewIndex", () => {
  it("renders a full html document with the concept title and summary", () => {
    const html = renderThemedReviewIndex({
      conceptTitle: "Gym Moc",
      conceptSummary: "A fitness platform prototype.",
      accentColor: "#2563eb",
      pages: [
        {
          path: "member-dashboard.html",
          label: "Member Dashboard",
          description: "Track workouts and progress.",
          thumbnailSvg: "<svg></svg>",
        },
      ],
    }).toString("utf8");

    expect(html).toContain("<!doctype html>");
    expect(html).toContain("Gym Moc");
    expect(html).toContain("A fitness platform prototype.");
    expect(html).toContain('href="member-dashboard.html"');
    expect(html).toContain("Member Dashboard");
    expect(html).toContain("<svg></svg>");
    expect(html).toContain("#2563eb");
  });

  it("escapes html-unsafe characters in page labels and descriptions", () => {
    const html = renderThemedReviewIndex({
      conceptTitle: "<script>alert(1)</script>",
      pages: [
        {
          path: "index.html",
          label: '<img src=x onerror=alert(1)>',
          description: "Contains <b>markup</b> & special chars",
          thumbnailSvg: "<svg></svg>",
        },
      ],
    }).toString("utf8");

    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).not.toContain("<img src=x onerror=alert(1)>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&amp;");
  });

  it("groups pages under their assigned section and keeps ungrouped pages under 'More screens'", () => {
    const html = renderThemedReviewIndex({
      conceptTitle: "Concept",
      pages: [
        { path: "a.html", label: "A", description: "Screen A", group: "Admin", thumbnailSvg: "<svg></svg>" },
        { path: "b.html", label: "B", description: "Screen B", group: "Admin", thumbnailSvg: "<svg></svg>" },
        { path: "c.html", label: "C", description: "Screen C", thumbnailSvg: "<svg></svg>" },
      ],
    }).toString("utf8");

    expect(html).toContain("Admin");
    expect(html).toContain("More screens");
    expect(html.indexOf("Admin")).toBeLessThan(html.indexOf("More screens"));
  });

  it("falls back to a default accent color when none or an invalid one is provided", () => {
    const html = renderThemedReviewIndex({
      conceptTitle: "Concept",
      accentColor: "not-a-color",
      pages: [],
    }).toString("utf8");

    expect(html).toContain("--accent: #0f766e");
  });
});
