import { describe, expect, it } from "vitest";

import { deterministicEnhanceComment } from "@/server/llm/providers/deterministic-comment-enhancer";

describe("deterministicEnhanceComment", () => {
  it("collapses whitespace, capitalizes sentences, and adds terminal punctuation", () => {
    expect(deterministicEnhanceComment("  make   the button   bigger ")).toBe(
      "Make the button bigger.",
    );
  });

  it("expands common shorthand and fixes contractions", () => {
    expect(deterministicEnhanceComment("pls fix this, it dont look right")).toBe(
      "Please fix this, it don't look right.",
    );
  });

  it("capitalizes standalone i", () => {
    expect(deterministicEnhanceComment("i think i would move this left")).toBe(
      "I think I would move this left.",
    );
  });

  it("capitalizes after sentence boundaries", () => {
    expect(deterministicEnhanceComment("change the color. it is too dark")).toBe(
      "Change the color. It is too dark.",
    );
  });

  it("keeps existing terminal punctuation", () => {
    expect(deterministicEnhanceComment("Is this the final label?")).toBe(
      "Is this the final label?",
    );
  });

  it("returns empty input unchanged", () => {
    expect(deterministicEnhanceComment("   ")).toBe("");
  });
});
