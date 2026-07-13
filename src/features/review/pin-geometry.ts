// Geometry for positioning comment pins over the prototype iframe.
//
// Pins must track the prototype content through zoom (CSS zoom on the frame
// document), internal scrolling, and viewer resizes. All functions here are
// pure over plain rects so they can be unit-tested in the node environment.
//
// Coordinate spaces:
// - "frame viewport" — CSS pixels relative to the iframe's visible viewport,
//   which coincides with the overlay container because the iframe fills it
//   with no border. `getBoundingClientRect()` inside the frame document
//   returns rects in this space, already reflecting zoom and scroll.
// - "stored document" — zoom/scroll-independent coordinates persisted on a
//   comment: a point inside a document of `viewportWidth` x `viewportHeight`
//   CSS pixels measured at zoom 1. Only the x/viewportWidth and
//   y/viewportHeight fractions matter for repositioning.

export type Rect = { left: number; top: number; width: number; height: number };
export type Point = { x: number; y: number };

export type StoredPinTarget = {
  x: number;
  y: number;
  viewportWidth: number;
  viewportHeight: number;
};

export type PinPlacement = { left: number; top: number; visible: boolean };

export type HighlightPlacement = {
  left: number;
  top: number;
  width: number;
  height: number;
  visible: boolean;
};

// Slack around the frame edge before an anchored pin is hidden.
export const pinVisibilityMargin = 4;

// Upper bound for stored document dimensions; matches the server-side schema.
export const maxStoredDimension = 100000;

export function rectCenter(rect: Rect): Point {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

// Maps a stored document-space target onto the current document box.
// `documentRect` is the frame document's documentElement bounding rect, which
// already accounts for the current zoom and scroll offset.
export function storedTargetToFramePoint(
  target: StoredPinTarget,
  documentRect: Rect,
): Point | null {
  if (
    target.viewportWidth <= 0 ||
    target.viewportHeight <= 0 ||
    documentRect.width <= 0 ||
    documentRect.height <= 0
  ) {
    return null;
  }
  return {
    x: documentRect.left + (target.x / target.viewportWidth) * documentRect.width,
    y: documentRect.top + (target.y / target.viewportHeight) * documentRect.height,
  };
}

export function placePin(point: Point, frameWidth: number, frameHeight: number): PinPlacement {
  const visible =
    point.x >= -pinVisibilityMargin &&
    point.x <= frameWidth + pinVisibilityMargin &&
    point.y >= -pinVisibilityMargin &&
    point.y <= frameHeight + pinVisibilityMargin;
  return { left: point.x, top: point.y, visible };
}

export function placeHighlight(
  rect: Rect,
  frameWidth: number,
  frameHeight: number,
): HighlightPlacement {
  const visible =
    rect.left + rect.width > 0 &&
    rect.left < frameWidth &&
    rect.top + rect.height > 0 &&
    rect.top < frameHeight;
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height, visible };
}

function clampDimension(value: number) {
  if (!Number.isFinite(value) || value < 1) {
    return 1;
  }
  return Math.min(Math.round(value), maxStoredDimension);
}

function clampFraction(value: number) {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(Math.max(value, 0), 1);
}

// Converts a point in frame-viewport coordinates into a stored document-space
// target. Dividing the document box by the active zoom recovers the document
// size at zoom 1; the point is kept as a fraction of the box so the roundtrip
// through `storedTargetToFramePoint` is exact regardless of zoom or scroll.
export function framePointToStoredTarget(
  point: Point,
  documentRect: Rect,
  zoom: number,
): StoredPinTarget {
  const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  const width = clampDimension(documentRect.width / safeZoom);
  const height = clampDimension(documentRect.height / safeZoom);
  const fractionX =
    documentRect.width > 0 ? clampFraction((point.x - documentRect.left) / documentRect.width) : 0;
  const fractionY =
    documentRect.height > 0 ? clampFraction((point.y - documentRect.top) / documentRect.height) : 0;
  return {
    x: Math.round(fractionX * width),
    y: Math.round(fractionY * height),
    viewportWidth: width,
    viewportHeight: height,
  };
}
