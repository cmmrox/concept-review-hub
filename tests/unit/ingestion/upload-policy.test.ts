import { describe, expect, it } from "vitest";

import { isAllowedPrototypePath } from "@/features/ingestion/upload-policy";

describe("prototype upload policy", () => {
  it("allows passive documentation files included with prototypes", () => {
    expect(isAllowedPrototypePath("uploads/JYMLY_ADMIN_MOBILE_APP_DESIGN.md")).toBe(true);
    expect(isAllowedPrototypePath("docs/readme.txt")).toBe(true);
    expect(isAllowedPrototypePath("exports/page-data.json")).toBe(true);
  });

  it("blocks executable or server-side file types", () => {
    expect(isAllowedPrototypePath("uploads/post-process.sh")).toBe(false);
    expect(isAllowedPrototypePath("server/index.php")).toBe(false);
    expect(isAllowedPrototypePath("tools/install.exe")).toBe(false);
  });
});
