import { describe, expect, it } from "vitest";

import { deriveFriendlyPageName, resolvePageDisplayName } from "@/lib/friendly-page-name";

describe("deriveFriendlyPageName", () => {
  it("strips the html extension and title-cases the filename", () => {
    expect(deriveFriendlyPageName("member-dashboard.html")).toBe("Member Dashboard");
  });

  it("strips tool-generated technical suffixes like .dc", () => {
    expect(deriveFriendlyPageName("Jymly Admin Mobile.dc.html")).toBe("Jymly Admin Mobile");
  });

  it("never leaves a .html extension in the result", () => {
    expect(deriveFriendlyPageName("checkout-flow.htm")).not.toContain(".htm");
    expect(deriveFriendlyPageName("checkout-flow.html")).not.toContain(".html");
  });

  it("maps root index.html to Home", () => {
    expect(deriveFriendlyPageName("index.html")).toBe("Home");
  });

  it("maps nested index.html to a '<Dir> Home' label", () => {
    expect(deriveFriendlyPageName("admin/index.html")).toBe("Admin Home");
  });

  it("handles underscores and multiple separators", () => {
    expect(deriveFriendlyPageName("member_profile-settings.html")).toBe("Member Profile Settings");
  });
});

describe("resolvePageDisplayName", () => {
  it("prefers an explicit displayName over everything else", () => {
    expect(
      resolvePageDisplayName({ displayName: "Member Dashboard", title: "details", path: "details.html" }),
    ).toBe("Member Dashboard");
  });

  it("falls back to the page's own <title> when no displayName is set", () => {
    expect(resolvePageDisplayName({ displayName: null, title: "Shared Details", path: "details.html" })).toBe(
      "Shared Details",
    );
  });

  it("ignores a title that is itself a bare filename and derives from the path instead", () => {
    expect(
      resolvePageDisplayName({ displayName: null, title: "details.html", path: "details.html" }),
    ).toBe("Details");
  });

  it("derives from the path when there is no displayName or title", () => {
    expect(resolvePageDisplayName({ displayName: null, title: null, path: "coach-scheduling.dc.html" })).toBe(
      "Coach Scheduling",
    );
  });
});
