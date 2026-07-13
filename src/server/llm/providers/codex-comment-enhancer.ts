import "server-only";

import { existsSync } from "node:fs";
import path from "node:path";
import { Codex } from "@openai/codex-sdk";

import { env } from "@/lib/env";
import type { CommentEnhancementInput, CommentEnhancementResult } from "@/server/llm/comment-enhancer-types";
import { buildCommentEnhancementPrompt } from "@/server/llm/prompts/comment-enhancement";
import {
  commentEnhancementJsonSchema,
  commentEnhancementSchema,
} from "@/server/llm/schemas/comment-enhancement";

function parseJsonResponse(response: string) {
  try {
    return JSON.parse(response);
  } catch {
    const match = response.match(/\{[\s\S]*\}/);
    if (!match) {
      throw new Error("Codex response did not contain valid JSON.");
    }
    return JSON.parse(match[0]);
  }
}

function codexEnvironment() {
  if (!env.CODEX_HOME) {
    return undefined;
  }
  return { ...process.env, CODEX_HOME: env.CODEX_HOME } as Record<string, string>;
}

function codexPathOverride() {
  if (env.CODEX_CLI_PATH) {
    return env.CODEX_CLI_PATH;
  }

  const localCodexPath = path.join(
    process.cwd(),
    "node_modules",
    ".bin",
    process.platform === "win32" ? "codex.cmd" : "codex",
  );
  return existsSync(localCodexPath) ? localCodexPath : undefined;
}

export async function codexEnhanceComment(
  input: CommentEnhancementInput,
): Promise<CommentEnhancementResult> {
  const abortController = new AbortController();
  const timeout = setTimeout(() => abortController.abort(), env.CODEX_TIMEOUT_MS);

  try {
    const codex = new Codex({
      codexPathOverride: codexPathOverride(),
      env: codexEnvironment(),
    });
    const thread = codex.startThread({
      model: env.CODEX_MODEL || undefined,
      sandboxMode: "read-only",
      workingDirectory: process.cwd(),
      skipGitRepoCheck: true,
      webSearchMode: "disabled",
      approvalPolicy: "never",
    });
    const turn = await thread.run(buildCommentEnhancementPrompt(input), {
      outputSchema: commentEnhancementJsonSchema,
      signal: abortController.signal,
    });
    const parsed = commentEnhancementSchema.parse(parseJsonResponse(turn.finalResponse));
    return {
      body: parsed.improvedComment,
      provider: "codex-sdk",
      model: env.CODEX_MODEL || null,
      usedFallback: false,
      error: null,
    };
  } finally {
    clearTimeout(timeout);
  }
}
