import { NextResponse } from "next/server";

import { findValidShareLink, isShareUnlocked } from "@/features/sharing/access";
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
  _request: Request,
  { params }: { params: Promise<{ token: string; filePath: string[] }> },
) {
  const { token, filePath } = await params;
  const shareLink = await findValidShareLink(token);
  const path = normalizePrototypePath(filePath);

  if (!shareLink || !path) {
    return new NextResponse("Not found", { status: 404 });
  }
  if (shareLink.passwordHash && !(await isShareUnlocked(shareLink.id, token))) {
    return new NextResponse("Password required", { status: 403 });
  }

  const file = await prisma.conceptFile.findFirst({
    where: {
      conceptId: shareLink.conceptId,
      versionId: shareLink.versionId,
      path,
    },
    select: { storageKey: true, mimeType: true, sizeBytes: true },
  });

  if (!file) {
    return new NextResponse("Not found", { status: 404 });
  }

  if (/\.html?$/i.test(path)) {
    const page = await prisma.conceptPage.findFirst({
      where: {
        conceptId: shareLink.conceptId,
        versionId: shareLink.versionId,
        path,
        isReviewEnabled: true,
      },
      select: { id: true },
    });
    if (!page) {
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
