"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Expand,
  Maximize,
  Minimize2,
  Minus,
  Plus,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { resolvePageDisplayName } from "@/lib/friendly-page-name";

type SharedPage = {
  id: string;
  path: string;
  title: string | null;
  displayName: string | null;
};

type ZoomMode = "fit" | "custom";

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.1;

function pageDisplayLabel(page: SharedPage) {
  return resolvePageDisplayName(page);
}

function clampZoom(value: number) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
}

const subscribeToHydration = () => () => undefined;

function useHydrated() {
  return useSyncExternalStore(subscribeToHydration, () => true, () => false);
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

function ZoomControls({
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

export function SharePrototypeViewer({
  conceptTitle,
  pages,
  selectedPage,
  token,
}: {
  conceptTitle: string;
  pages: SharedPage[];
  selectedPage: SharedPage;
  token: string;
}) {
  const [activePageId, setActivePageId] = useState(selectedPage.id);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [zoomMode, setZoomMode] = useState<ZoomMode>("fit");
  const isHydrated = useHydrated();
  const fullscreenRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const zoomRef = useRef(zoom);
  const zoomModeRef = useRef<ZoomMode>(zoomMode);
  const pinchStartRef = useRef<{ distance: number; zoom: number } | null>(null);
  const removeFrameGestureListenersRef = useRef<(() => void) | null>(null);

  const activePage = pages.find((page) => page.id === activePageId) ?? selectedPage;
  const activeIndex = Math.max(0, pages.findIndex((page) => page.id === activePage.id));
  const canGoPrevious = activeIndex > 0;
  const canGoNext = activeIndex < pages.length - 1;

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

  const handleIframeLoad = useCallback(() => {
    removeFrameGestureListenersRef.current?.();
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
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsFullscreen(false);
      }
    };

    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = isFullscreen ? "hidden" : "";
    const animationFrame = requestAnimationFrame(() => {
      if (zoomModeRef.current === "fit") {
        fitConceptToViewer();
      }
    });

    return () => {
      cancelAnimationFrame(animationFrame);
      document.body.style.overflow = "";
    };
  }, [fitConceptToViewer, isFullscreen]);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe || typeof ResizeObserver === "undefined") {
      return;
    }

    const observer = new ResizeObserver(() => {
      if (zoomModeRef.current === "fit") {
        fitConceptToViewer();
      }
    });
    observer.observe(iframe);
    return () => observer.disconnect();
  }, [fitConceptToViewer]);

  useEffect(
    () => () => {
      removeFrameGestureListenersRef.current?.();
    },
    [],
  );

  async function enterFullscreen() {
    setIsFullscreen(true);
    try {
      await fullscreenRef.current?.requestFullscreen();
    } catch {
      // Browser fullscreen can be unavailable in tests or embedded contexts.
      // The CSS fullscreen overlay still provides the intended viewing mode.
    }
  }

  async function exitFullscreen() {
    setIsFullscreen(false);
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => undefined);
    }
  }

  function showPreviousPage() {
    if (canGoPrevious) {
      setActivePageId(pages[activeIndex - 1].id);
    }
  }

  function showNextPage() {
    if (canGoNext) {
      setActivePageId(pages[activeIndex + 1].id);
    }
  }

  const zoomControls = (
    <ZoomControls
      isDark={isFullscreen}
      mode={zoomMode}
      onActualSize={() => applyZoom(1)}
      onFit={fitConceptToViewer}
      onZoomIn={() => changeZoom(ZOOM_STEP)}
      onZoomOut={() => changeZoom(-ZOOM_STEP)}
      zoom={zoom}
    />
  );

  const iframe = (
    <iframe
      className={cn(
        "w-full rounded border border-border bg-white",
        isFullscreen ? "h-full border-white/10" : "h-[65dvh] sm:h-[680px]",
      )}
      onLoad={handleIframeLoad}
      ref={iframeRef}
      sandbox="allow-forms allow-modals allow-popups allow-same-origin allow-scripts"
      src={`/api/share/${token}/files/${activePage.path}`}
      title={`Shared prototype preview: ${pageDisplayLabel(activePage)}`}
    />
  );

  return (
    <div
      className={cn(
        isFullscreen
          ? "fixed inset-0 z-50 flex flex-col bg-[#050b12] p-2 text-white sm:p-4"
          : "space-y-3 sm:space-y-4",
      )}
      data-testid="share-prototype-viewer"
      ref={fullscreenRef}
    >
      {isFullscreen ? (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-2 rounded border border-white/10 bg-white/10 px-2 py-2 shadow-panel backdrop-blur sm:mb-3 sm:gap-3 sm:px-3">
            <div className="hidden min-w-0 md:block">
              <p className="truncate text-xs text-white/60">{conceptTitle}</p>
              <p className="truncate text-sm font-semibold">{pageDisplayLabel(activePage)}</p>
            </div>
            <div className="flex min-w-0 basis-full items-center justify-center gap-2 sm:basis-auto sm:flex-1">
              <button
                aria-label="Previous page"
                className="focus-ring inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border border-white/15 bg-black/20 text-white disabled:opacity-40"
                disabled={!canGoPrevious}
                onClick={showPreviousPage}
                type="button"
              >
                <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              </button>
              <label className="sr-only" htmlFor="fullscreen-page-select">
                Pages
              </label>
              <select
                className="focus-ring h-9 w-full min-w-0 max-w-[360px] rounded border border-white/15 bg-black/30 px-2 text-sm text-white sm:px-3"
                id="fullscreen-page-select"
                onChange={(event) => setActivePageId(event.target.value)}
                value={activePage.id}
              >
                {pages.map((page) => (
                  <option className="bg-slate-950 text-white" key={page.id} value={page.id}>
                    {pageDisplayLabel(page)}
                  </option>
                ))}
              </select>
              <button
                aria-label="Next page"
                className="focus-ring inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border border-white/15 bg-black/20 text-white disabled:opacity-40"
                disabled={!canGoNext}
                onClick={showNextPage}
                type="button"
              >
                <ChevronRight aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
            {zoomControls}
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <span className="hidden rounded bg-white/10 px-2 py-1 text-xs text-white/75 lg:inline">
                Esc to exit
              </span>
              <button
                aria-label="Exit fullscreen"
                className="focus-ring inline-flex h-9 items-center gap-2 rounded border border-white/15 bg-white/10 px-2.5 text-sm font-medium text-white hover:bg-white/15 sm:px-3"
                onClick={exitFullscreen}
                type="button"
              >
                <Minimize2 aria-hidden="true" className="h-4 w-4" />
                <span className="hidden sm:inline">Exit fullscreen</span>
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden rounded bg-black/40">{iframe}</div>
          <p className="mt-1.5 text-center text-xs text-white/60 sm:mt-2">
            {pageDisplayLabel(activePage)} · {activeIndex + 1} of {pages.length}
            <span> · Pinch with two fingers to zoom</span>
          </p>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <nav aria-label="Shared prototype pages" className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1">
              {pages.map((page) => (
                <Button
                  asChild
                  className="shrink-0"
                  key={page.id}
                  size="sm"
                  variant={page.id === activePage.id ? "primary" : "secondary"}
                >
                  <Link href={`/share/${token}?pageId=${page.id}`}>{pageDisplayLabel(page)}</Link>
                </Button>
              ))}
            </nav>
            {isHydrated ? (
              <Button
                aria-label="Fullscreen"
                className="shrink-0"
                onClick={enterFullscreen}
                size="sm"
                type="button"
                variant="secondary"
              >
                <Expand aria-hidden="true" className="h-4 w-4" />
                <span className="hidden sm:inline">Fullscreen</span>
              </Button>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {zoomControls}
            <p className="text-xs text-muted-foreground">
              <span className="sm:hidden">Pinch with two fingers to zoom</span>
              <span className="hidden sm:inline">Use Fit to see the whole concept, or zoom in for details.</span>
            </p>
          </div>
          {iframe}
        </>
      )}
    </div>
  );
}
