import { describe, expect, it } from "vitest";

import {
  buildElementSelector,
  describeElement,
  elementTextSnippet,
  maxTextSnippetLength,
  type AnnotatableElement,
} from "@/features/review/element-annotation";

type FakeElementInit = {
  tagName: string;
  id?: string;
  attributes?: Record<string, string>;
  textContent?: string | null;
};

class FakeElement implements AnnotatableElement {
  tagName: string;
  id: string;
  textContent: string | null;
  parentElement: FakeElement | null = null;
  previousElementSibling: FakeElement | null = null;
  nextElementSibling: FakeElement | null = null;
  private attributes: Record<string, string>;

  constructor(init: FakeElementInit) {
    this.tagName = init.tagName.toUpperCase();
    this.id = init.id ?? "";
    this.textContent = init.textContent ?? "";
    this.attributes = init.attributes ?? {};
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null;
  }
}

function appendChildren(parent: FakeElement, children: FakeElement[]) {
  children.forEach((child, index) => {
    child.parentElement = parent;
    child.previousElementSibling = children[index - 1] ?? null;
    child.nextElementSibling = children[index + 1] ?? null;
  });
  return parent;
}

function pageWithBody(children: FakeElement[]) {
  const body = new FakeElement({ tagName: "body" });
  appendChildren(body, children);
  return body;
}

describe("buildElementSelector", () => {
  it("returns the tag itself for body and html", () => {
    expect(buildElementSelector(new FakeElement({ tagName: "body" }))).toBe("body");
    expect(buildElementSelector(new FakeElement({ tagName: "html" }))).toBe("html");
  });

  it("anchors on a safe element id", () => {
    const button = new FakeElement({ tagName: "button", id: "save-changes" });
    pageWithBody([button]);
    expect(buildElementSelector(button)).toBe("#save-changes");
  });

  it("anchors on the nearest ancestor id and appends a structural path", () => {
    const section = new FakeElement({ tagName: "section", id: "pricing" });
    const first = new FakeElement({ tagName: "article" });
    const second = new FakeElement({ tagName: "article" });
    pageWithBody([section]);
    appendChildren(section, [first, second]);

    expect(buildElementSelector(second)).toBe("#pricing > article:nth-of-type(2)");
  });

  it("prefers data-testid over structural segments", () => {
    const nav = new FakeElement({ tagName: "nav", attributes: { "data-testid": "main-nav" } });
    const link = new FakeElement({ tagName: "a" });
    pageWithBody([nav]);
    appendChildren(nav, [link]);

    expect(buildElementSelector(link)).toBe('nav[data-testid="main-nav"] > a');
  });

  it("builds a body-rooted nth-of-type path when no id or testid exists", () => {
    const header = new FakeElement({ tagName: "header" });
    const main = new FakeElement({ tagName: "main" });
    const firstParagraph = new FakeElement({ tagName: "p" });
    const secondParagraph = new FakeElement({ tagName: "p" });
    pageWithBody([header, main]);
    appendChildren(main, [firstParagraph, secondParagraph]);

    expect(buildElementSelector(secondParagraph)).toBe("body > main > p:nth-of-type(2)");
    expect(buildElementSelector(firstParagraph)).toBe("body > main > p:nth-of-type(1)");
  });

  it("skips unsafe ids that are not valid identifiers", () => {
    const div = new FakeElement({ tagName: "div", id: "1 weird id" });
    pageWithBody([div]);
    expect(buildElementSelector(div)).toBe("body > div");
  });

  it("escapes quotes in data-testid values", () => {
    const div = new FakeElement({ tagName: "div", attributes: { "data-testid": 'a"b' } });
    pageWithBody([div]);
    expect(buildElementSelector(div)).toBe('div[data-testid="a\\"b"]');
  });
});

describe("elementTextSnippet", () => {
  it("normalizes whitespace", () => {
    const element = new FakeElement({ tagName: "p", textContent: "  Hello\n   world \t again " });
    expect(elementTextSnippet(element)).toBe("Hello world again");
  });

  it("truncates long content with an ellipsis", () => {
    const element = new FakeElement({ tagName: "p", textContent: "x".repeat(500) });
    const snippet = elementTextSnippet(element);
    expect(snippet.length).toBeLessThanOrEqual(maxTextSnippetLength);
    expect(snippet.endsWith("…")).toBe(true);
  });
});

describe("describeElement", () => {
  it("labels elements with tag and text", () => {
    const element = new FakeElement({ tagName: "button", textContent: "Save changes" });
    expect(describeElement(element)).toBe("<button> “Save changes”");
  });

  it("falls back to the bare tag when there is no text", () => {
    const element = new FakeElement({ tagName: "img", textContent: "" });
    expect(describeElement(element)).toBe("<img>");
  });
});
