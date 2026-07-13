export type CommentEnhancementTargetType = "PAGE" | "ELEMENT";

export type CommentEnhancementInput = {
  body: string;
  conceptTitle: string | null;
  pageTitle: string | null;
  targetType: CommentEnhancementTargetType;
  selector: string | null;
  textSnippet: string | null;
};

export type CommentEnhancementResult = {
  body: string;
  provider: "codex-sdk" | "deterministic";
  model: string | null;
  usedFallback: boolean;
  error: { message: string; code: string } | null;
};
