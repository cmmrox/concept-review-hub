// Rule-based comment cleanup used when LLM_PROVIDER=deterministic and as the
// fallback when the Codex SDK is unavailable. Pure and unit-testable.

const wordReplacements: Array<[RegExp, string]> = [
  [/\bpls\b/gi, "please"],
  [/\bplz\b/gi, "please"],
  [/\bthx\b/gi, "thanks"],
  [/\bdont\b/gi, "don't"],
  [/\bcant\b/gi, "can't"],
  [/\bwont\b/gi, "won't"],
  [/\bdoesnt\b/gi, "doesn't"],
  [/\bisnt\b/gi, "isn't"],
  [/\bwasnt\b/gi, "wasn't"],
  [/\bshouldnt\b/gi, "shouldn't"],
  [/\bcouldnt\b/gi, "couldn't"],
  [/\bwouldnt\b/gi, "wouldn't"],
  [/\bdidnt\b/gi, "didn't"],
  [/\bim\b/gi, "I'm"],
  [/\bive\b/gi, "I've"],
  [/\bi\b/g, "I"],
];

export function deterministicEnhanceComment(body: string): string {
  let text = body.replace(/\s+/g, " ").trim();
  if (!text) {
    return text;
  }

  for (const [pattern, replacement] of wordReplacements) {
    text = text.replace(pattern, replacement);
  }

  // Capitalize the start of each sentence.
  text = text.replace(/(^|[.!?]\s+)([a-z])/g, (match, boundary: string, letter: string) => {
    return `${boundary}${letter.toUpperCase()}`;
  });

  // Normalize spacing before punctuation and ensure a terminal mark.
  text = text.replace(/\s+([,.!?;:])/g, "$1");
  if (!/[.!?]$/.test(text)) {
    text = `${text}.`;
  }

  return text;
}
