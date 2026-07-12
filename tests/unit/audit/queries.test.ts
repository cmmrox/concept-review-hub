import { describe, expect, it } from "vitest";

import {
  buildAuditWhere,
  decodeAuditCursor,
  encodeAuditCursor,
} from "@/features/audit/queries";

describe("audit cursor", () => {
  it("round-trips createdAt and id", () => {
    const cursor = { createdAt: new Date("2026-07-12T10:30:00.123Z"), id: "cmev1abc" };
    expect(decodeAuditCursor(encodeAuditCursor(cursor))).toEqual(cursor);
  });

  it("rejects missing, malformed, and invalid-date cursors", () => {
    expect(decodeAuditCursor(undefined)).toBeNull();
    expect(decodeAuditCursor("")).toBeNull();
    expect(decodeAuditCursor("not-base64url-json")).toBeNull();
    expect(decodeAuditCursor(Buffer.from("no-separator").toString("base64url"))).toBeNull();
    expect(decodeAuditCursor(Buffer.from("not-a-date|id").toString("base64url"))).toBeNull();
    expect(decodeAuditCursor(Buffer.from("2026-07-12T10:30:00.123Z|").toString("base64url"))).toBeNull();
  });
});

describe("buildAuditWhere", () => {
  const workspaceId = "ws_1";

  it("always scopes to the workspace", () => {
    expect(buildAuditWhere(workspaceId, {}, null)).toEqual({ AND: [{ workspaceId }] });
  });

  it("adds keyset conditions strictly older than the cursor row", () => {
    const cursor = { createdAt: new Date("2026-07-12T10:30:00.000Z"), id: "cmev1abc" };
    const where = buildAuditWhere(workspaceId, {}, cursor);
    expect(where.AND).toContainEqual({
      OR: [
        { createdAt: { lt: cursor.createdAt } },
        { createdAt: cursor.createdAt, id: { lt: cursor.id } },
      ],
    });
  });

  it("applies entity, action, search, and date filters", () => {
    const from = new Date("2026-07-01T00:00:00.000Z");
    const to = new Date("2026-07-12T00:00:00.000Z");
    const where = buildAuditWhere(
      workspaceId,
      { entityType: "Comment", actionContains: "comment.", search: "reviewer@example.com", from, to },
      null,
    );
    expect(where.AND).toContainEqual({ entityType: "Comment" });
    expect(where.AND).toContainEqual({
      action: { contains: "comment.", mode: "insensitive" },
    });
    expect(where.AND).toContainEqual({ createdAt: { gte: from } });
    expect(where.AND).toContainEqual({ createdAt: { lte: to } });
    const search = (where.AND as Array<Record<string, unknown>>).find((clause) => "OR" in clause);
    expect(search).toBeDefined();
  });
});
