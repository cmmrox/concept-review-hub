"use client";

import {
  Expand,
  FileText,
  Minimize2,
  Monitor,
  Paperclip,
  Pin,
  Plus,
  Smartphone,
  Tablet,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { usePrototypeZoom, ZoomControls, ZOOM_STEP } from "@/components/prototype/zoom";
import { createCommentAction } from "@/features/review/actions";
import { cn } from "@/lib/cn";

type ReviewPinFormProps = {
  conceptId: string;
  pageId: string;
  iframeSrc: string;
  pageTitle: string;
  pins: Array<{
    id: string;
    number: number;
    x: number | null;
    y: number | null;
    viewportWidth: number | null;
    viewportHeight: number | null;
  }>;
};

const viewports = [
  { icon: Monitor, label: "Desktop", width: "100%" },
  { icon: Tablet, label: "Tablet", width: 820 },
  { icon: Smartphone, label: "Mobile", width: 390 },
];

export function ReviewPinForm({
  conceptId,
  pageId,
  iframeSrc,
  pageTitle,
  pins,
}: ReviewPinFormProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const fullscreenRef = useRef<HTMLElement>(null);
  const [draftPin, setDraftPin] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [pageNote, setPageNote] = useState(false);
  const [commentMode, setCommentMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [viewport, setViewport] = useState(viewports[0]);
  const {
    applyZoom,
    changeZoom,
    fitConceptToViewer,
    handleIframeLoad,
    iframeRef,
    refitIfFit,
    zoom,
    zoomMode,
  } = usePrototypeZoom();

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

  function placePin(event: React.MouseEvent<HTMLDivElement>) {
    if (!commentMode || !frameRef.current) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const rect = frameRef.current.getBoundingClientRect();
    setDraftPin({
      x: Math.round(event.clientX - rect.left),
      y: Math.round(event.clientY - rect.top),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    });
    // The comment form lives outside the canvas, so return to the normal
    // layout as soon as a pin is dropped in fullscreen.
    if (isFullscreen) {
      void exitFullscreen();
    }
  }

  const viewportButtons = viewports.map((option) => {
    const Icon = option.icon;
    return (
      <Button
        aria-pressed={viewport.label === option.label}
        key={option.label}
        onClick={() => setViewport(option)}
        size="sm"
        type="button"
        variant={viewport.label === option.label ? "primary" : "secondary"}
      >
        <Icon aria-hidden="true" className="h-4 w-4" />
        <span className={cn(isFullscreen && "hidden lg:inline")}>{option.label}</span>
      </Button>
    );
  });

  const placePinButton = (
    <Button
      aria-pressed={commentMode}
      onClick={() => {
        setCommentMode((value) => !value);
        setPageNote(false);
      }}
      size="sm"
      type="button"
      variant={commentMode ? "primary" : "secondary"}
    >
      <Pin aria-hidden="true" className="h-4 w-4" />
      {commentMode ? "Placing pins" : "Place pin"}
    </Button>
  );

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

  return (
    <div className="grid min-h-[calc(100vh-14rem)] gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section
        className={cn(
          "min-w-0",
          isFullscreen
            ? "fixed inset-0 z-50 flex flex-col bg-[#050b12] p-2 text-white sm:p-4"
            : "rounded border border-border bg-background shadow-panel",
        )}
        data-fullscreen={isFullscreen}
        data-testid="review-canvas-section"
        ref={fullscreenRef}
      >
        {isFullscreen ? (
          <div className="mb-2 flex flex-wrap items-center gap-2 rounded border border-white/10 bg-white/10 px-2 py-2 shadow-panel backdrop-blur sm:mb-3 sm:gap-3 sm:px-3">
            <div className="hidden min-w-0 md:block">
              <p className="truncate text-xs text-white/60">Review canvas</p>
              <p className="truncate text-sm font-semibold">{pageTitle}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {viewportButtons}
              {placePinButton}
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
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-3">
              <div>
                <p className="text-xs text-muted-foreground">Review canvas</p>
                <h2 className="font-semibold">{pageTitle}</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {viewportButtons}
                <Button
                  aria-pressed={pageNote}
                  onClick={() => {
                    setPageNote((value) => !value);
                    setDraftPin(null);
                    setCommentMode(false);
                  }}
                  size="sm"
                  type="button"
                  variant={pageNote ? "primary" : "secondary"}
                >
                  <FileText aria-hidden="true" className="h-4 w-4" />
                  Page note
                </Button>
                {placePinButton}
                <Button
                  aria-label="Fullscreen"
                  onClick={enterFullscreen}
                  size="sm"
                  type="button"
                  variant="secondary"
                >
                  <Expand aria-hidden="true" className="h-4 w-4" />
                  <span className="hidden sm:inline">Fullscreen</span>
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
              {zoomControls}
              <p className="text-xs text-muted-foreground">
                <span className="sm:hidden">Pinch with two fingers to zoom</span>
                <span className="hidden sm:inline">Use Fit to see the whole page, or zoom in for details.</span>
              </p>
            </div>
          </>
        )}
        <div
          className={cn(
            "overflow-auto",
            isFullscreen ? "min-h-0 flex-1 rounded bg-black/40 p-2" : "bg-muted p-3",
          )}
          data-testid="prototype-canvas"
        >
          <div
            className={cn(
              "relative mx-auto max-w-full overflow-hidden bg-surface transition-[width]",
              isFullscreen ? "h-full" : "h-[65dvh] sm:h-[680px]",
              !isFullscreen && viewport.label !== "Desktop" && "rounded border border-border shadow-panel",
            )}
            data-testid="prototype-frame"
            data-viewport={viewport.label}
            onClick={placePin}
            ref={frameRef}
            style={{
              flex: "0 0 auto",
              width: typeof viewport.width === "number" ? `${viewport.width}px` : viewport.width,
            }}
          >
            <iframe
              className={cn("h-full w-full border-0 bg-white", commentMode && "pointer-events-none")}
              onLoad={handleIframeLoad}
              ref={iframeRef}
              sandbox="allow-forms allow-modals allow-popups allow-same-origin allow-scripts"
              src={iframeSrc}
              title={`Prototype preview: ${pageTitle}`}
            />
            {commentMode ? (
              <div
                aria-hidden="true"
                className="absolute inset-0 z-10 cursor-crosshair bg-accent/5 ring-1 ring-inset ring-accent/30"
                data-testid="pin-placement-overlay"
                onClick={placePin}
              />
            ) : null}
            {pins.map((pin) => {
              if (
                pin.x === null ||
                pin.y === null ||
                pin.viewportWidth === null ||
                pin.viewportHeight === null
              ) {
                return null;
              }
              return (
                <a
                  className="absolute z-20 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-accent text-xs font-bold text-white shadow-panel"
                  href={`#comment-${pin.id}`}
                  key={pin.id}
                  style={{
                    left: `${(pin.x / pin.viewportWidth) * 100}%`,
                    top: `${(pin.y / pin.viewportHeight) * 100}%`,
                  }}
                >
                  {pin.number}
                </a>
              );
            })}
            {draftPin ? (
              <div
                className="absolute z-30 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground shadow-panel"
                style={{
                  left: `${(draftPin.x / draftPin.width) * 100}%`,
                  top: `${(draftPin.y / draftPin.height) * 100}%`,
                }}
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
              </div>
            ) : null}
            {pageNote ? (
              <div className="absolute inset-x-4 top-4 z-30 rounded border border-primary bg-background/95 p-3 text-sm font-medium text-primary shadow-panel">
                Page note mode is active.
              </div>
            ) : null}
          </div>
        </div>
        {isFullscreen ? (
          <p className="mt-1.5 text-center text-xs text-white/60 sm:mt-2">
            {pageTitle}
            <span> · Pinch with two fingers to zoom</span>
            {commentMode ? <span> · Click the page to drop a pin and return</span> : null}
          </p>
        ) : null}
      </section>

      <aside className="rounded border border-border bg-background shadow-panel">
        <div className="border-b border-border p-4">
          <h2 className="font-semibold">New comment</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {pageNote
              ? "Write a whole-page note."
              : draftPin
                ? "Write the note for the selected pin."
                : "Enable pin mode and click the prototype."}
          </p>
        </div>
        <form action={createCommentAction} className="space-y-4 p-4">
          <input name="conceptId" type="hidden" value={conceptId} />
          <input name="pageId" type="hidden" value={pageId} />
          <input name="targetType" type="hidden" value={pageNote ? "PAGE" : "AREA"} />
          <input name="x" type="hidden" value={draftPin?.x ?? 0} />
          <input name="y" type="hidden" value={draftPin?.y ?? 0} />
          <input name="viewportWidth" type="hidden" value={draftPin?.width ?? 1} />
          <input name="viewportHeight" type="hidden" value={draftPin?.height ?? 1} />
          <label className="block text-sm font-medium" htmlFor="body">
            Comment
          </label>
          <textarea
            className="focus-ring min-h-28 w-full rounded border border-border bg-background px-3 py-2 text-sm"
            disabled={!draftPin && !pageNote}
            id="body"
            maxLength={4000}
            minLength={3}
            name="body"
            placeholder="Describe the issue or requested change"
            required
          />
          <label className="flex cursor-pointer items-center gap-2 rounded border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">
            <Paperclip aria-hidden="true" className="h-4 w-4" />
            <span>Attach image, PDF, or text file</span>
            <input
              accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain"
              className="sr-only"
              disabled={!draftPin && !pageNote}
              name="attachment"
              type="file"
            />
          </label>
          <label className="flex cursor-pointer items-start gap-2 text-sm text-muted-foreground">
            <input
              className="mt-0.5"
              disabled={!draftPin && !pageNote}
              name="isInternal"
              type="checkbox"
              value="on"
            />
            <span>
              Internal note{" "}
              <span className="text-xs">(hidden from guests when a share link hides internal notes)</span>
            </span>
          </label>
          <Button className="w-full" disabled={!draftPin && !pageNote} type="submit">
            Add comment
          </Button>
        </form>
      </aside>
    </div>
  );
}
