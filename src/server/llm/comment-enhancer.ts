import "server-only";

import { env } from "@/lib/env";
import { codexErrorPayload, shouldFallbackFromCodexError } from "@/server/llm/codex-error-policy";
import type { CommentEnhancementInput, CommentEnhancementResult } from "@/server/llm/comment-enhancer-types";
import { deterministicEnhanceComment } from "@/server/llm/providers/deterministic-comment-enhancer";

function deterministicResult(input: CommentEnhancementInput): CommentEnhancementResult {
  return {
    body: deterministicEnhanceComment(input.body),
    provider: "deterministic",
    model: null,
    usedFallback: false,
    error: null,
  };
}

export async function enhanceReviewComment(
  input: CommentEnhancementInput,
): Promise<CommentEnhancementResult> {
  if (env.LLM_PROVIDER === "deterministic") {
    return deterministicResult(input);
  }

  try {
    const { codexEnhanceComment } = await import("@/server/llm/providers/codex-comment-enhancer");
    return await codexEnhanceComment(input);
  } catch (error) {
    if (!shouldFallbackFromCodexError(error, env.CODEX_AUTH_REQUIRED)) {
      throw error;
    }

    return {
      ...deterministicResult(input),
      usedFallback: true,
      error: codexErrorPayload(error),
    };
  }
}
