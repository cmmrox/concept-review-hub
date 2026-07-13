import type { CommentEnhancementInput } from "@/server/llm/comment-enhancer-types";

export const commentEnhancementPromptVersion = "comment-enhancement/v1";

function targetContext(input: CommentEnhancementInput) {
  if (input.targetType === "ELEMENT") {
    return [
      "The reviewer selected a specific HTML element on the page.",
      input.selector ? `CSS selector of the element: ${input.selector}` : null,
      input.textSnippet ? `Visible text of the element: "${input.textSnippet}"` : null,
    ]
      .filter(Boolean)
      .join("\n");
  }
  return "The reviewer wrote a note about the whole page.";
}

export function buildCommentEnhancementPrompt(input: CommentEnhancementInput) {
  return [
    "You are polishing a design-review comment inside a prototype review tool.",
    "The comment will be exported later and used as an instruction to improve the design, so it must be clear and actionable.",
    "",
    "Context:",
    input.conceptTitle ? `Prototype concept: ${input.conceptTitle}` : null,
    input.pageTitle ? `Page under review: ${input.pageTitle}` : null,
    targetContext(input),
    "",
    "Rewrite the reviewer's draft comment below:",
    "- Fix grammar, spelling, and punctuation.",
    "- Improve clarity and make the requested change easy to act on.",
    "- Keep the reviewer's intent and meaning; do not invent new requirements.",
    "- Keep it concise (1-3 sentences unless the draft is genuinely longer).",
    "- Write in the same language as the draft.",
    "- You may reference the selected element or page naturally, but do not include raw CSS selectors in the text.",
    "",
    "Draft comment:",
    '"""',
    input.body,
    '"""',
    "",
    'Respond with JSON only: {"improvedComment": string}.',
  ]
    .filter((line) => line !== null)
    .join("\n");
}
