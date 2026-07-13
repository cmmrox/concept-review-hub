// Helpers for element-level annotations on the prototype review canvas.
// They operate on a structural subset of `Element` so the selector logic can
// be unit-tested in the node environment without a real DOM.

export type AnnotatableElement = {
  tagName: string;
  id: string;
  getAttribute(name: string): string | null;
  parentElement: AnnotatableElement | null;
  previousElementSibling: AnnotatableElement | null;
  nextElementSibling: AnnotatableElement | null;
  textContent: string | null;
};

export const maxSelectorLength = 1000;
export const maxTextSnippetLength = 240;

const safeIdentifierPattern = /^[A-Za-z][\w-]*$/;
const maxSelectorDepth = 10;

function cssEscapeAttributeValue(value: string) {
  return value.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
}

function sameTagPosition(element: AnnotatableElement) {
  const tagName = element.tagName;
  let index = 1;
  let hasSameTagSiblings = false;

  for (let sibling = element.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
    if (sibling.tagName === tagName) {
      index += 1;
      hasSameTagSiblings = true;
    }
  }
  for (let sibling = element.nextElementSibling; sibling && !hasSameTagSiblings; sibling = sibling.nextElementSibling) {
    if (sibling.tagName === tagName) {
      hasSameTagSiblings = true;
    }
  }

  return { index, hasSameTagSiblings };
}

function segmentFor(element: AnnotatableElement) {
  const tag = element.tagName.toLowerCase();

  if (element.id && safeIdentifierPattern.test(element.id)) {
    return { segment: `#${element.id}`, terminal: true };
  }

  const testId = element.getAttribute("data-testid");
  if (testId && testId.length <= 80) {
    return { segment: `${tag}[data-testid="${cssEscapeAttributeValue(testId)}"]`, terminal: true };
  }

  const { index, hasSameTagSiblings } = sameTagPosition(element);
  return {
    segment: hasSameTagSiblings ? `${tag}:nth-of-type(${index})` : tag,
    terminal: false,
  };
}

// Builds a CSS selector that stays stable across page reloads: anchored on the
// nearest id or data-testid ancestor, otherwise a tag/nth-of-type path from body.
export function buildElementSelector(element: AnnotatableElement): string {
  const tag = element.tagName.toLowerCase();
  if (tag === "html" || tag === "body") {
    return tag;
  }

  const segments: string[] = [];
  let current: AnnotatableElement | null = element;
  let depth = 0;

  while (current && depth < maxSelectorDepth) {
    const currentTag = current.tagName.toLowerCase();
    if (currentTag === "html" || currentTag === "body") {
      break;
    }

    const { segment, terminal } = segmentFor(current);
    segments.unshift(segment);
    if (terminal) {
      return segments.join(" > ").slice(0, maxSelectorLength);
    }

    current = current.parentElement;
    depth += 1;
  }

  return ["body", ...segments].join(" > ").slice(0, maxSelectorLength);
}

export function elementTextSnippet(element: AnnotatableElement): string {
  const text = (element.textContent ?? "").replace(/\s+/g, " ").trim();
  if (text.length <= maxTextSnippetLength) {
    return text;
  }
  return `${text.slice(0, maxTextSnippetLength - 1).trimEnd()}…`;
}

// Short human-readable label for the selected element, e.g. `button "Save changes"`.
export function describeElement(element: AnnotatableElement): string {
  const tag = element.tagName.toLowerCase();
  const snippet = elementTextSnippet(element);
  if (!snippet) {
    return `<${tag}>`;
  }
  const shortText = snippet.length > 48 ? `${snippet.slice(0, 47).trimEnd()}…` : snippet;
  return `<${tag}> “${shortText}”`;
}
