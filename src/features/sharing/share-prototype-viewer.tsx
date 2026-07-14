"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Expand, Minimize2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { usePrototypeZoom, ZoomControls, ZOOM_STEP } from "@/components/prototype/zoom";
import { cn } from "@/lib/cn";
import { resolvePageDisplayName } from "@/lib/friendly-page-name";

type SharedPage = {
  id: string;
  path: string;
  title: string | null;
  displayName: string | null;
};

function pageDisplayLabel(page: SharedPage) {
  return resolvePageDisplayName(page);
}

const subscribeToHydration = () => () => undefined;

function useHydrated() {
  return useSyncExternalStore(subscribeToHydration, () => true, () => false);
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
  const isHydrated = useHydrated();
  const fullscreenRef = useRef<HTMLDivElement>(null);
  const {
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
  } = usePrototypeZoom();

  const activePage = pages.find((page) => page.id === activePageId) ?? selectedPage;

  // Reset the loading overlay whenever the previewed page changes so the
  // spinner reappears while the next prototype page loads in the iframe.
  useEffect(() => {
    setFrameLoaded(false);
  }, [activePage.path, setFrameLoaded]);
  const activeIndex = Math.max(0, pages.findIndex((page) => page.id === activePage.id));
  const canGoPrevious = activeIndex > 0;
  const canGoNext = activeIndex < pages.length - 1;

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
      refitIfFit();
    });

    return () => {
      cancelAnimationFrame(animationFrame);
      document.body.style.overflow = "";
    };
  }, [isFullscreen, refitIfFit]);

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
    <div className={cn("relative w-full", isFullscreen ? "h-full" : "h-[65dvh] sm:h-[680px]")}>
      <iframe
        className={cn(
          "h-full w-full rounded border border-border bg-white",
          isFullscreen && "border-white/10",
        )}
        onLoad={handleIframeLoad}
        ref={iframeRef}
        sandbox="allow-forms allow-modals allow-popups allow-same-origin allow-scripts"
        src={`/api/share/${token}/files/${activePage.path}`}
        title={`Shared prototype preview: ${pageDisplayLabel(activePage)}`}
      />
      {!frameLoaded ? (
        <div
          className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded bg-white/70 text-muted-foreground backdrop-blur-sm"
          data-testid="share-frame-loading"
        >
          <Spinner size="lg" />
          <p className="text-sm font-medium">Loading prototype…</p>
        </div>
      ) : null}
    </div>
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
