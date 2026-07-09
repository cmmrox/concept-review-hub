import { describe, expect, it } from "vitest";

import {
  transformPrototypeHtml,
  transformPrototypeSupportRuntime,
} from "@/server/prototypes/response-transform";

describe("prototype response transforms", () => {
  it("moves risky templated SVG numeric/path attributes into runtime-safe data attributes", () => {
    const html = '<svg><path d="{{ nv.icon }}"/><circle cx="{{ d.x }}" cy="{{ d.y }}" r="3"/></svg>';

    expect(transformPrototypeHtml(html)).toBe(
      '<svg><path d="M0 0" data-dc-svg-d="{{ nv.icon }}"/><circle cx="0" data-dc-svg-cx="{{ d.x }}" cy="0" data-dc-svg-cy="{{ d.y }}" r="3"/></svg>',
    );
  });

  it("patches the dc runtime to compile data-dc-svg attributes as real SVG props", () => {
    const patched = transformPrototypeSupportRuntime("const value = 1;\n      let key = name;\n      key = key.toLowerCase();");

    expect(patched).toContain('key.startsWith("data-dc-svg-")');
    expect(transformPrototypeSupportRuntime(patched)).toBe(patched);
  });
});
