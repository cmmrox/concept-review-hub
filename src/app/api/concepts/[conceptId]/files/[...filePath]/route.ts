import { NextResponse } from "next/server";

import { requireSession } from "@/features/auth/session";
import { prisma } from "@/lib/prisma";
import { transformPrototypeResponseBody } from "@/server/prototypes/response-transform";
import { prototypeContentSecurityPolicy } from "@/server/security/prototype-csp";
import { getObjectBufferIfExists } from "@/server/storage/objects";

const contentTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

function normalizePrototypePath(parts: string[]) {
  const decoded = parts.map((part) => decodeURIComponent(part));
  if (
    decoded.length === 0 ||
    decoded.some((part) => part === "" || part === "." || part === ".." || part.includes("\\"))
  ) {
    return null;
  }
  return decoded.join("/");
}

function contentTypeForPath(path: string) {
  const dot = path.lastIndexOf(".");
  if (dot === -1) {
    return "application/octet-stream";
  }
  return contentTypes[path.slice(dot).toLowerCase()] ?? "application/octet-stream";
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ conceptId: string; filePath: string[] }> },
) {
  const [{ conceptId, filePath }, session] = await Promise.all([params, requireSession()]);
  const path = normalizePrototypePath(filePath);
  const versionId = new URL(request.url).searchParams.get("versionId");
  const preview = new URL(request.url).searchParams.get("preview") === "1";

  if (!path || !session.workspace) {
    return new NextResponse("Not found", { status: 404 });
  }

  const file = await prisma.conceptFile.findFirst({
    where: {
      conceptId,
      path,
      ...(versionId ? { versionId } : { version: { isCurrent: true } }),
      concept: { workspaceId: session.workspace.id },
    },
    select: { storageKey: true, mimeType: true, sizeBytes: true },
  });

  if (!file) {
    return new NextResponse("Not found", { status: 404 });
  }

  if (/\.html?$/i.test(path)) {
    const page = await prisma.conceptPage.findFirst({
      where: {
        conceptId,
        path,
        ...(versionId ? { versionId } : { version: { isCurrent: true } }),
      },
      select: { isReviewEnabled: true },
    });
    const canPreviewDisabled =
      preview &&
      (session.membership?.role === "OWNER" || session.membership?.role === "ADMIN");
    if (!page || (!page.isReviewEnabled && !canPreviewDisabled)) {
      return new NextResponse("Not found", { status: 404 });
    }
  }

  const stored = await getObjectBufferIfExists(file.storageKey);
  if (!stored) {
    return new NextResponse("Not found", { status: 404 });
  }

  const body = transformPrototypeResponseBody(path, stored);
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Cache-Control": "private, max-age=60",
      "Content-Length": body.byteLength.toString(),
      "Content-Security-Policy": prototypeContentSecurityPolicy,
      "Content-Type": file.mimeType ?? contentTypeForPath(path),
      "X-Content-Type-Options": "nosniff",
    },
  });
}
