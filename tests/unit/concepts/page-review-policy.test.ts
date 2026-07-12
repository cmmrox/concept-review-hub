import { describe, expect, it } from "vitest";

import {
  normalizePageConfiguration,
  isPageConfigurationChanged,
  selectGeneratedIndexPages,
  selectEffectiveReviewPage,
  validatePageConfiguration,
} from "@/features/concepts/page-review-policy";

describe("page review policy", () => {
  const pages = [
    { id: "page-a", path: "a.html", isReviewEnabled: true },
    { id: "page-b", path: "b.html", isReviewEnabled: false },
    { id: "page-c", path: "c.html", isReviewEnabled: true },
  ];

  it("normalizes order to contiguous array positions", () => {
    expect(
      normalizePageConfiguration([
        { id: "page-c", isReviewEnabled: true },
        { id: "page-a", isReviewEnabled: false },
      ]),
    ).toEqual([
      { id: "page-c", isReviewEnabled: true, sortOrder: 0 },
      { id: "page-a", isReviewEnabled: false, sortOrder: 1 },
    ]);
  });

  it("rejects duplicate, missing, foreign, and zero-enabled configurations", () => {
    expect(
      validatePageConfiguration(
        [
          { id: "page-a", isReviewEnabled: true },
          { id: "page-a", isReviewEnabled: false },
        ],
        ["page-a", "page-b"],
      ),
    ).toContain("duplicate");
    expect(
      validatePageConfiguration([{ id: "page-a", isReviewEnabled: true }], ["page-a", "page-b"]),
    ).toContain("out of date");
    expect(
      validatePageConfiguration(
        [
          { id: "page-a", isReviewEnabled: true },
          { id: "foreign", isReviewEnabled: true },
        ],
        ["page-a", "page-b"],
      ),
    ).toContain("another version");
    expect(
      validatePageConfiguration(
        [
          { id: "page-a", isReviewEnabled: false },
          { id: "page-b", isReviewEnabled: false },
        ],
        ["page-a", "page-b"],
      ),
    ).toContain("At least one");
  });

  it("allows an empty version and valid complete configurations", () => {
    expect(validatePageConfiguration([], [])).toBeNull();
    expect(
      validatePageConfiguration(
        [
          { id: "page-b", isReviewEnabled: false },
          { id: "page-a", isReviewEnabled: true },
        ],
        ["page-a", "page-b"],
      ),
    ).toBeNull();
  });

  it("selects only enabled pages with requested, entry, then ordered fallback priority", () => {
    expect(selectEffectiveReviewPage(pages, "page-c", "a.html")?.id).toBe("page-c");
    expect(selectEffectiveReviewPage(pages, "page-b", "a.html")?.id).toBe("page-a");
    expect(selectEffectiveReviewPage(pages, "missing", "b.html")?.id).toBe("page-a");
    expect(
      selectEffectiveReviewPage(
        pages.map((page) => ({ ...page, isReviewEnabled: false })),
        null,
        "a.html",
      ),
    ).toBeNull();
  });

  it("keeps generated-index cards in enabled saved order and excludes the index itself", () => {
    expect(
      selectGeneratedIndexPages([
        { id: "index", isReviewEnabled: true, isGeneratedReviewIndex: true },
        { id: "second", isReviewEnabled: true, isGeneratedReviewIndex: false },
        { id: "hidden", isReviewEnabled: false, isGeneratedReviewIndex: false },
        { id: "first", isReviewEnabled: true, isGeneratedReviewIndex: false },
      ]).map((page) => page.id),
    ).toEqual(["second", "first"]);
  });

  it("treats an identical normalized save as idempotent", () => {
    const normalized = normalizePageConfiguration([
      { id: "page-a", isReviewEnabled: true },
      { id: "page-b", isReviewEnabled: false },
    ]);
    expect(isPageConfigurationChanged(normalized, normalized)).toBe(false);
    expect(
      isPageConfigurationChanged(normalized, [
        normalized[1],
        normalized[0],
      ]),
    ).toBe(false);
    expect(
      isPageConfigurationChanged(normalized, [
        { ...normalized[0], isReviewEnabled: false },
        normalized[1],
      ]),
    ).toBe(true);
  });
});
