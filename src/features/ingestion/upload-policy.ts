import path from "node:path";
import { z } from "zod";

import { allowedPrototypeExtensions, blockedPrototypeExtensions } from "@/server/security/upload-policy";

const defaultMaxZipBytes = Number(process.env.MAX_ZIP_BYTES ?? 524_288_000);

export const uploadConceptSchema = z.object({
  title: z.string().trim().min(2, "Concept name must be at least 2 characters."),
});

export function assertZipFile(file: File, maxZipBytes = defaultMaxZipBytes) {
  if (!file || file.size === 0) {
    throw new Error("Choose a ZIP file to upload.");
  }

  if (file.size > maxZipBytes) {
    throw new Error("ZIP file exceeds the configured upload limit.");
  }

  const lowerName = file.name.toLowerCase();
  if (!lowerName.endsWith(".zip")) {
    throw new Error("Only ZIP files are accepted.");
  }
}

export function isAllowedPrototypePath(filePath: string) {
  const extension = path.extname(filePath).toLowerCase();
  if (blockedPrototypeExtensions.has(extension)) {
    return false;
  }
  if (!extension) {
    return true;
  }
  return allowedPrototypeExtensions.has(extension);
}

const ignoredPrototypeExtensions = new Set([".jsx"]);

export function isIgnoredPrototypePath(filePath: string) {
  return ignoredPrototypeExtensions.has(path.extname(filePath).toLowerCase());
}
