"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Expand, Minimize2 } from "lucide-react";

import { Button } from "@/components/ui/button";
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

  const activePage = pages.find((page) => page.id === activePageId) ?? selectedPage;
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
    return () => {
      document.body.style.overflow = "";
    };
  }, [isFullscreen]);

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

  const iframe = (
    <iframe
      className={cn(
        "w-full rounded border border-border bg-white",
        isFullscreen ? "h-[calc(100vh-6.5rem)] border-white/10" : "h-[680px]",
      )}
      sandbox="allow-forms allow-modals allow-popups allow-same-origin allow-scripts"
      src={`/api/share/${token}/files/${activePage.path}`}
      title={`Shared prototype preview: ${pageDisplayLabel(activePage)}`}
    />
  );

  return (
    <div
      className={cn(
        isFullscreen
          ? "fixed inset-0 z-50 flex flex-col bg-[#050b12] p-4 text-white"
          : "space-y-4",
      )}
      data-testid="share-prototype-viewer"
      ref={fullscreenRef}
    >
      {isFullscreen ? (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded border border-white/10 bg-white/10 px-3 py-2 shadow-panel backdrop-blur">
            <div className="min-w-0">
              <p className="truncate text-xs text-white/60">{conceptTitle}</p>
              <p className="truncate text-sm font-semibold">{pageDisplayLabel(activePage)}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                aria-label="Previous page"
                className="focus-ring inline-flex h-9 w-9 items-center justify-center rounded border border-white/15 bg-black/20 text-white disabled:opacity-40"
                disabled={!canGoPrevious}
                onClick={showPreviousPage}
                type="button"
              >
                <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              </button>
              <label className="text-xs font-medium text-white/70" htmlFor="fullscreen-page-select">
                Pages
              </label>
              <select
                className="focus-ring h-9 max-w-[min(60vw,360px)] rounded border border-white/15 bg-black/30 px-3 text-sm text-white"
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
                className="focus-ring inline-flex h-9 w-9 items-center justify-center rounded border border-white/15 bg-black/20 text-white disabled:opacity-40"
                disabled={!canGoNext}
                onClick={showNextPage}
                type="button"
              >
                <ChevronRight aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-white/10 px-2 py-1 text-xs text-white/75">Esc to exit</span>
              <button
                className="focus-ring inline-flex h-9 items-center gap-2 rounded border border-white/15 bg-white/10 px-3 text-sm font-medium text-white hover:bg-white/15"
                onClick={exitFullscreen}
                type="button"
              >
                <Minimize2 aria-hidden="true" className="h-4 w-4" />
                Exit fullscreen
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden rounded bg-black/40">{iframe}</div>
          <p className="mt-2 text-center text-xs text-white/60">
            {activeIndex + 1} of {pages.length}
          </p>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav aria-label="Shared prototype pages" className="flex min-w-0 flex-1 gap-2 overflow-x-auto">
              {pages.map((page) => (
                <Button
                  asChild
                  key={page.id}
                  size="sm"
                  variant={page.id === selectedPage.id ? "primary" : "secondary"}
                >
                  <Link href={`/share/${token}?pageId=${page.id}`}>{pageDisplayLabel(page)}</Link>
                </Button>
              ))}
            </nav>
            {isHydrated ? (
              <Button onClick={enterFullscreen} size="sm" type="button" variant="secondary">
                <Expand aria-hidden="true" className="h-4 w-4" />
                Fullscreen
              </Button>
            ) : null}
          </div>
          {iframe}
        </>
      )}
    </div>
  );
}
