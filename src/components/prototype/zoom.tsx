"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize, Minus, Plus } from "lucide-react";

import { cn } from "@/lib/cn";

export type ZoomMode = "fit" | "custom";

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 2;
export const ZOOM_STEP = 0.1;

export function clampZoom(value: number) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
}

function touchDistance(touches: TouchList) {
  const first = touches.item(0);
  const second = touches.item(1);
  if (!first || !second) {
    return 0;
  }

  return Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY);
}

function setFrameZoom(frameDocument: Document, zoom: number) {
  frameDocument.documentElement.style.zoom = String(zoom);
}

function prepareFrameForTouchGestures(frameDocument: Document) {
  const documentElement = frameDocument.documentElement;
  documentElement.style.touchAction = "pan-x pan-y";

  const bodyBackground = frameDocument.body
    ? frameDocument.defaultView?.getComputedStyle(frameDocument.body).backgroundColor
    : null;
  if (!bodyBackground || bodyBackground === "rgba(0, 0, 0, 0)" || bodyBackground === "transparent") {
    documentElement.style.backgroundColor = "white";
  }
}

// Zoom state for a same-origin prototype iframe: content zoom via the frame
// document's CSS zoom, fit-to-viewer, and two-finger pinch gestures. Consumers
// wire `iframeRef` and `handleIframeLoad` to their iframe element.
export function usePrototypeZoom() {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [zoom, setZoom] = useState(1);
  const [zoomMode, setZoomMode] = useState<ZoomMode>("fit");
  const [frameLoaded, setFrameLoaded] = useState(false);
  const zoomRef = useRef(zoom);
  const zoomModeRef = useRef<ZoomMode>(zoomMode);
  const pinchStartRef = useRef<{ distance: number; zoom: number } | null>(null);
  const removeFrameGestureListenersRef = useRef<(() => void) | null>(null);

  const applyZoom = useCallback((nextZoom: number, mode: ZoomMode = "custom") => {
    const normalizedZoom = clampZoom(nextZoom);
    const frameDocument = iframeRef.current?.contentDocument;
    if (frameDocument) {
      setFrameZoom(frameDocument, normalizedZoom);
    }
    zoomRef.current = normalizedZoom;
    zoomModeRef.current = mode;
    setZoom(normalizedZoom);
    setZoomMode(mode);
  }, []);

  const fitConceptToViewer = useCallback(() => {
    const iframe = iframeRef.current;
    const frameDocument = iframe?.contentDocument;
    if (!iframe || !frameDocument?.body) {
      return;
    }

    setFrameZoom(frameDocument, 1);
    const documentElement = frameDocument.documentElement;
    const contentWidth = Math.max(documentElement.scrollWidth, frameDocument.body.scrollWidth, 1);
    const contentHeight = Math.max(documentElement.scrollHeight, frameDocument.body.scrollHeight, 1);
    const availableWidth = Math.max(iframe.clientWidth - 2, 1);
    const availableHeight = Math.max(iframe.clientHeight - 2, 1);
    const fittedZoom = Math.min(1, availableWidth / contentWidth, availableHeight / contentHeight);

    applyZoom(fittedZoom, "fit");
    iframe.contentWindow?.scrollTo({ left: 0, top: 0 });
  }, [applyZoom]);

  const changeZoom = useCallback(
    (delta: number) => {
      const nextZoom = Math.round((zoomRef.current + delta) * 10) / 10;
      applyZoom(nextZoom);
    },
    [applyZoom],
  );

  const refitIfFit = useCallback(() => {
    if (zoomModeRef.current === "fit") {
      fitConceptToViewer();
    }
  }, [fitConceptToViewer]);

  const handleIframeLoad = useCallback(() => {
    removeFrameGestureListenersRef.current?.();
    setFrameLoaded(true);
    const iframe = iframeRef.current;
    const frameDocument = iframe?.contentDocument;
    if (!iframe || !frameDocument) {
      return;
    }

    prepareFrameForTouchGestures(frameDocument);

    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 2) {
        return;
      }

      pinchStartRef.current = {
        distance: touchDistance(event.touches),
        zoom: zoomRef.current,
      };
      event.preventDefault();
    };

    const handleTouchMove = (event: TouchEvent) => {
      const pinchStart = pinchStartRef.current;
      if (event.touches.length !== 2 || !pinchStart || pinchStart.distance === 0) {
        return;
      }

      const scaleChange = touchDistance(event.touches) / pinchStart.distance;
      applyZoom(pinchStart.zoom * scaleChange);
      event.preventDefault();
    };

    const handleTouchEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) {
        pinchStartRef.current = null;
      }
    };

    frameDocument.addEventListener("touchstart", handleTouchStart, { passive: false });
    frameDocument.addEventListener("touchmove", handleTouchMove, { passive: false });
    frameDocument.addEventListener("touchend", handleTouchEnd);
    frameDocument.addEventListener("touchcancel", handleTouchEnd);

    removeFrameGestureListenersRef.current = () => {
      frameDocument.removeEventListener("touchstart", handleTouchStart);
      frameDocument.removeEventListener("touchmove", handleTouchMove);
      frameDocument.removeEventListener("touchend", handleTouchEnd);
      frameDocument.removeEventListener("touchcancel", handleTouchEnd);
    };

    requestAnimationFrame(() => {
      if (zoomModeRef.current === "fit") {
        fitConceptToViewer();
      } else {
        applyZoom(zoomRef.current);
      }
    });
  }, [applyZoom, fitConceptToViewer]);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe || typeof ResizeObserver === "undefined") {
      return;
    }

    const observer = new ResizeObserver(() => {
      refitIfFit();
    });
    observer.observe(iframe);
    return () => observer.disconnect();
  }, [refitIfFit]);

  useEffect(
    () => () => {
      removeFrameGestureListenersRef.current?.();
    },
    [],
  );

  return {
    applyZoom,
    changeZoom,
    fitConceptToViewer,
    frameLoaded,
    handleIframeLoad,
    iframeRef,
    refitIfFit,
    setFrameLoaded,
    zoom,
    zoomMode,
  };
}

export function ZoomControls({
  isDark,
  mode,
  onActualSize,
  onFit,
  onZoomIn,
  onZoomOut,
  zoom,
}: {
  isDark: boolean;
  mode: ZoomMode;
  onActualSize: () => void;
  onFit: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  zoom: number;
}) {
  const buttonClassName = cn(
    "focus-ring inline-flex h-9 items-center justify-center rounded border text-sm font-medium transition disabled:opacity-40",
    isDark
      ? "border-white/15 bg-black/20 text-white hover:bg-white/10"
      : "border-border bg-background text-foreground hover:bg-muted",
  );

  return (
    <div
      aria-label="Concept zoom controls"
      className={cn(
        "flex shrink-0 items-center gap-1 rounded p-1",
        isDark ? "bg-black/25" : "border border-border bg-muted/40",
      )}
      role="toolbar"
    >
      <button
        aria-label="Zoom out"
        className={cn(buttonClassName, "w-9")}
        disabled={zoom <= MIN_ZOOM}
        onClick={onZoomOut}
        type="button"
      >
        <Minus aria-hidden="true" className="h-4 w-4" />
      </button>
      <output
        aria-label="Zoom level"
        className="min-w-12 text-center text-xs font-semibold tabular-nums"
      >
        {Math.round(zoom * 100)}%
      </output>
      <button
        aria-label="Zoom in"
        className={cn(buttonClassName, "w-9")}
        disabled={zoom >= MAX_ZOOM}
        onClick={onZoomIn}
        type="button"
      >
        <Plus aria-hidden="true" className="h-4 w-4" />
      </button>
      <button
        aria-label="Fit concept to viewer"
        aria-pressed={mode === "fit"}
        className={cn(
          buttonClassName,
          "gap-1.5 px-2.5",
          mode === "fit" && (isDark ? "bg-white/15" : "bg-background shadow-sm"),
        )}
        onClick={onFit}
        type="button"
      >
        <Maximize aria-hidden="true" className="h-3.5 w-3.5" />
        Fit
      </button>
      <button
        aria-label="Actual size (100%)"
        className={cn(buttonClassName, "px-2.5")}
        onClick={onActualSize}
        type="button"
      >
        100%
      </button>
    </div>
  );
}
