export function codexErrorPayload(error: unknown) {
  if (error instanceof Error) {
    return { message: error.message, code: error.name || "Error" };
  }
  return { message: "Unknown Codex SDK planning error.", code: "UnknownError" };
}

export function shouldFallbackFromCodexError(error: unknown, authRequired: boolean) {
  if (!authRequired) {
    return true;
  }

  const payload = codexErrorPayload(error);
  const message = payload.message.toLowerCase();
  const code = payload.code.toLowerCase();

  if (
    message.includes("usage limit") ||
    message.includes("rate limit") ||
    message.includes("quota") ||
    message.includes("capacity") ||
    message.includes("temporarily unavailable") ||
    message.includes("overloaded") ||
    message.includes("try again") ||
    message.includes("timed out") ||
    message.includes("timeout") ||
    message.includes("abort") ||
    message.includes("did not contain valid json") ||
    message.includes("selected an unknown entry file") ||
    code.includes("abort") ||
    code.includes("timeout")
  ) {
    return true;
  }

  return false;
}
