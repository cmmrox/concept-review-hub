import "server-only";

import { createHash } from "node:crypto";

export type RateLimitResult = {
  allowed: boolean;
  count: number;
  limit: number;
  retryAfterSeconds: number;
};

function hashKey(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

const rateLimitBuckets = new Map<string, { count: number; expiresAt: number }>();

export async function checkRateLimit({
  key,
  limit,
  namespace,
  windowSeconds,
}: {
  key: string;
  limit: number;
  namespace: string;
  windowSeconds: number;
}): Promise<RateLimitResult> {
  const bucketKey = `${namespace}:${hashKey(key)}`;
  const now = Date.now();
  const existing = rateLimitBuckets.get(bucketKey);
  const bucket =
    existing && existing.expiresAt > now
      ? existing
      : { count: 0, expiresAt: now + windowSeconds * 1000 };

  bucket.count += 1;
  rateLimitBuckets.set(bucketKey, bucket);

  return {
    allowed: bucket.count <= limit,
    count: bucket.count,
    limit,
    retryAfterSeconds: Math.max(1, Math.ceil((bucket.expiresAt - now) / 1000)),
  };
}

export function rateLimitMessage(result: RateLimitResult) {
  const minutes = Math.max(1, Math.ceil(result.retryAfterSeconds / 60));
  return `Too many attempts. Try again in about ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}
