import { describe, expect, it } from "vitest";

import {
  framePointToStoredTarget,
  maxStoredDimension,
  pinVisibilityMargin,
  placeHighlight,
  placePin,
  rectCenter,
  storedTargetToFramePoint,
} from "@/features/review/pin-geometry";

describe("rectCenter", () => {
  it("returns the center of a rect", () => {
    expect(rectCenter({ left: 10, top: 20, width: 100, height: 40 })).toEqual({ x: 60, y: 40 });
  });
});

describe("storedTargetToFramePoint", () => {
  it("maps stored document coordinates onto an unscrolled document at zoom 1", () => {
    const point = storedTargetToFramePoint(
      { x: 300, y: 500, viewportWidth: 1200, viewportHeight: 2000 },
      { left: 0, top: 0, width: 1200, height: 2000 },
    );
    expect(point).toEqual({ x: 300, y: 500 });
  });

  it("follows the document when it is scrolled and zoomed", () => {
    // Document zoomed to 50% (600x1000 visual) and scrolled down 400px.
    const point = storedTargetToFramePoint(
      { x: 300, y: 500, viewportWidth: 1200, viewportHeight: 2000 },
      { left: 0, top: -400, width: 600, height: 1000 },
    );
    expect(point).toEqual({ x: 150, y: -150 });
  });

  it("returns null for degenerate dimensions", () => {
    expect(
      storedTargetToFramePoint(
        { x: 10, y: 10, viewportWidth: 0, viewportHeight: 100 },
        { left: 0, top: 0, width: 100, height: 100 },
      ),
    ).toBeNull();
    expect(
      storedTargetToFramePoint(
        { x: 10, y: 10, viewportWidth: 100, viewportHeight: 100 },
        { left: 0, top: 0, width: 0, height: 100 },
      ),
    ).toBeNull();
  });
});

describe("placePin", () => {
  it("keeps pins inside the frame visible", () => {
    expect(placePin({ x: 50, y: 60 }, 800, 600)).toEqual({ left: 50, top: 60, visible: true });
  });

  it("hides pins scrolled out of the frame", () => {
    expect(placePin({ x: 50, y: -pinVisibilityMargin - 1 }, 800, 600).visible).toBe(false);
    expect(placePin({ x: 800 + pinVisibilityMargin + 1, y: 50 }, 800, 600).visible).toBe(false);
  });

  it("allows a small margin of slack at the edges", () => {
    expect(placePin({ x: -pinVisibilityMargin, y: 0 }, 800, 600).visible).toBe(true);
    expect(placePin({ x: 0, y: 600 + pinVisibilityMargin }, 800, 600).visible).toBe(true);
  });
});

describe("placeHighlight", () => {
  it("marks a rect overlapping the frame as visible", () => {
    const placement = placeHighlight({ left: -10, top: 10, width: 50, height: 20 }, 800, 600);
    expect(placement).toEqual({ left: -10, top: 10, width: 50, height: 20, visible: true });
  });

  it("marks a rect fully outside the frame as hidden", () => {
    expect(placeHighlight({ left: 900, top: 10, width: 50, height: 20 }, 800, 600).visible).toBe(false);
    expect(placeHighlight({ left: 0, top: -30, width: 50, height: 20 }, 800, 600).visible).toBe(false);
  });
});

describe("framePointToStoredTarget", () => {
  it("stores document dimensions at zoom 1", () => {
    const stored = framePointToStoredTarget(
      { x: 150, y: -150 },
      { left: 0, top: -400, width: 600, height: 1000 },
      0.5,
    );
    expect(stored).toEqual({ x: 300, y: 500, viewportWidth: 1200, viewportHeight: 2000 });
  });

  it("roundtrips through storedTargetToFramePoint at any zoom and scroll", () => {
    const documentRect = { left: -37, top: -912, width: 1534, height: 5120 };
    const point = { x: 341, y: 207 };
    const stored = framePointToStoredTarget(point, documentRect, 1.2);
    const restored = storedTargetToFramePoint(stored, documentRect);
    expect(restored).not.toBeNull();
    // Stored coordinates are integers, so the roundtrip may drift by up to
    // half a stored pixel scaled by the zoom factor.
    expect(Math.abs(restored!.x - point.x)).toBeLessThan(1);
    expect(Math.abs(restored!.y - point.y)).toBeLessThan(1);
  });

  it("clamps fractions and dimensions to safe bounds", () => {
    const stored = framePointToStoredTarget(
      { x: -50, y: 999999 },
      { left: 0, top: 0, width: 400, height: 400 },
      0.001,
    );
    expect(stored.x).toBe(0);
    expect(stored.y).toBe(stored.viewportHeight);
    expect(stored.viewportWidth).toBeLessThanOrEqual(maxStoredDimension);
    expect(stored.viewportHeight).toBeLessThanOrEqual(maxStoredDimension);
  });

  it("falls back to zoom 1 for invalid zoom values", () => {
    const stored = framePointToStoredTarget(
      { x: 100, y: 100 },
      { left: 0, top: 0, width: 800, height: 600 },
      0,
    );
    expect(stored.viewportWidth).toBe(800);
    expect(stored.viewportHeight).toBe(600);
  });
});
