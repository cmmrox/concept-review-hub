"use client";

import {
  Expand,
  FileText,
  Minimize2,
  Monitor,
  MousePointerClick,
  Paperclip,
  Smartphone,
  Sparkles,
  Tablet,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { SubmitButton } from "@/components/ui/submit-button";
import { usePrototypeZoom, ZoomControls, ZOOM_STEP } from "@/components/prototype/zoom";
import { createCommentAction } from "@/features/review/actions";
import {
  buildElementSelector,
  describeElement,
  elementTextSnippet,
} from "@/features/review/element-annotation";
import { enhanceCommentAction } from "@/features/review/enhance-action";
import {
  framePointToStoredTarget,
  placeHighlight,
  placePin,
  rectCenter,
  storedTargetToFramePoint,
  type HighlightPlacement,
  type PinPlacement,
} from "@/features/review/pin-geometry";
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
    targetType: string;
    selector: string | null;
  }>;
};

type DraftElement = {
  selector: string;
  textSnippet: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

function queryFrameElement(frameDocument: Document, selector: string) {
  try {
    return frameDocument.querySelector(selector);
  } catch {
    // Stored selectors can become invalid CSS across prototype versions.
    return null;
  }
}

function highlightsEqual(a: HighlightPlacement | null, b: HighlightPlacement | null) {
  if (a === null || b === null) {
    return a === b;
  }
  return (
    a.left === b.left &&
    a.top === b.top &&
    a.width === b.width &&
    a.height === b.height &&
    a.visible === b.visible
  );
}

// The overlay recomputes every animation frame; skip the re-render when nothing moved.
function placementsEqual(a: Record<string, PinPlacement>, b: Record<string, PinPlacement>) {
  const aKeys = Object.keys(a);
  if (aKeys.length !== Object.keys(b).length) {
    return false;
  }
  return aKeys.every((key) => {
    const next = b[key];
    return (
      next !== undefined &&
      a[key].left === next.left &&
      a[key].top === next.top &&
      a[key].visible === next.visible
    );
  });
}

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
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [draftElement, setDraftElement] = useState<DraftElement | null>(null);
  const [pageNote, setPageNote] = useState(false);
  const [annotateMode, setAnnotateMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [frameLoadTick, setFrameLoadTick] = useState(0);
  const [hasText, setHasText] = useState(false);
  const [enhancePending, setEnhancePending] = useState(false);
  const [enhanceMessage, setEnhanceMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [viewport, setViewport] = useState(viewports[0]);
  const {
    applyZoom,
    changeZoom,
    fitConceptToViewer,
    frameLoaded,
    handleIframeLoad,
    iframeRef,
    refitIfFit,
    zoom,
    zoomMode,
  } = usePrototypeZoom();
  const zoomValueRef = useRef(zoom);
  zoomValueRef.current = zoom;
  const [pinPlacements, setPinPlacements] = useState<Record<string, PinPlacement>>({});
  const [draftHighlight, setDraftHighlight] = useState<HighlightPlacement | null>(null);

  // Recompute pin and highlight positions from the live iframe state so they
  // track the prototype content through zoom, scroll, and viewport changes.
  // Element pins anchor to their stored CSS selector; pins whose selector no
  // longer resolves fall back to their stored document-space coordinates.
  const recomputeOverlay = useCallback(() => {
    const frame = frameRef.current;
    const frameDocument = iframeRef.current?.contentDocument;
    if (!frame || !frameDocument?.documentElement) {
      return;
    }
    const frameWidth = frame.clientWidth;
    const frameHeight = frame.clientHeight;
    const documentRect = frameDocument.documentElement.getBoundingClientRect();

    const nextPlacements: Record<string, PinPlacement> = {};
    for (const pin of pins) {
      const element = pin.selector ? queryFrameElement(frameDocument, pin.selector) : null;
      const point = element
        ? rectCenter(element.getBoundingClientRect())
        : pin.x !== null && pin.y !== null && pin.viewportWidth !== null && pin.viewportHeight !== null
          ? storedTargetToFramePoint(
              {
                x: pin.x,
                y: pin.y,
                viewportWidth: pin.viewportWidth,
                viewportHeight: pin.viewportHeight,
              },
              documentRect,
            )
          : null;
      if (point) {
        nextPlacements[pin.id] = placePin(point, frameWidth, frameHeight);
      }
    }
    setPinPlacements((previous) => (placementsEqual(previous, nextPlacements) ? previous : nextPlacements));

    if (draftElement) {
      const element = queryFrameElement(frameDocument, draftElement.selector);
      const next = element
        ? placeHighlight(element.getBoundingClientRect(), frameWidth, frameHeight)
        : null;
      setDraftHighlight((previous) => (highlightsEqual(previous, next) ? previous : next));
    } else {
      setDraftHighlight(null);
    }
  }, [draftElement, iframeRef, pins]);

  // Keep the overlay glued to the frame content through two complementary
  // channels. Scroll/resize listeners give synchronous updates and keep
  // working when the tab is occluded and animation frames are throttled;
  // they re-attach on every load tick because the iframe's inner window is
  // replaced when its document loads, silently dropping old listeners. The
  // animation-frame loop additionally tracks layout changes inside the
  // prototype itself (animations, expanding sections) that fire no events.
  // The equality bail-outs in `recomputeOverlay` keep re-renders at zero
  // while nothing moves.
  useEffect(() => {
    recomputeOverlay();

    let animationFrame = 0;
    const tick = () => {
      recomputeOverlay();
      animationFrame = requestAnimationFrame(tick);
    };
    animationFrame = requestAnimationFrame(tick);

    const frameWindow = iframeRef.current?.contentWindow;
    frameWindow?.addEventListener("scroll", recomputeOverlay, true);
    frameWindow?.addEventListener("resize", recomputeOverlay);
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined" && frameRef.current) {
      observer = new ResizeObserver(recomputeOverlay);
      observer.observe(frameRef.current);
    }

    return () => {
      cancelAnimationFrame(animationFrame);
      frameWindow?.removeEventListener("scroll", recomputeOverlay, true);
      frameWindow?.removeEventListener("resize", recomputeOverlay);
      observer?.disconnect();
    };
  }, [recomputeOverlay, iframeRef, frameLoadTick, zoom, viewport, isFullscreen]);

  // The iframe can finish loading before React hydrates, in which case the
  // React `onLoad` prop never fires; run the load handling for an
  // already-complete document so fit zoom and annotation wiring still engage.
  useEffect(() => {
    const frameDocument = iframeRef.current?.contentDocument;
    if (
      frameDocument &&
      frameDocument.readyState === "complete" &&
      frameDocument.location?.href !== "about:blank"
    ) {
      handleIframeLoad();
      setFrameLoadTick((tick) => tick + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  // Element annotation mode: highlight hovered elements inside the same-origin
  // prototype iframe and capture a CSS selector + text snippet on click.
  useEffect(() => {
    if (!annotateMode) {
      return;
    }
    const iframe = iframeRef.current;
    const frameDocument = iframe?.contentDocument;
    if (!iframe || !frameDocument) {
      return;
    }

    let hovered: HTMLElement | null = null;
    let savedOutline = "";
    let savedOutlineOffset = "";

    const clearHover = () => {
      if (hovered) {
        hovered.style.outline = savedOutline;
        hovered.style.outlineOffset = savedOutlineOffset;
        hovered = null;
      }
    };

    const annotatableTarget = (target: EventTarget | null) => {
      const element = target as HTMLElement | null;
      if (
        !element ||
        typeof element.tagName !== "string" ||
        element === frameDocument.documentElement ||
        element === frameDocument.body
      ) {
        return null;
      }
      return element;
    };

    const onMouseOver = (event: MouseEvent) => {
      const target = annotatableTarget(event.target);
      if (!target) {
        clearHover();
        return;
      }
      if (target === hovered) {
        return;
      }
      clearHover();
      hovered = target;
      savedOutline = target.style.outline;
      savedOutlineOffset = target.style.outlineOffset;
      target.style.outline = "2px solid #4f46e5";
      target.style.outlineOffset = "1px";
    };

    const swallowEvent = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };

    const onClick = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const target = annotatableTarget(event.target);
      if (!target) {
        return;
      }

      clearHover();

      // Store the element's position in document space at zoom 1 so the pin
      // can be re-anchored regardless of the zoom or scroll state at capture.
      const documentRect = frameDocument.documentElement.getBoundingClientRect();
      const stored = framePointToStoredTarget(
        rectCenter(target.getBoundingClientRect()),
        documentRect,
        zoomValueRef.current,
      );

      setDraftElement({
        selector: buildElementSelector(target),
        textSnippet: elementTextSnippet(target),
        label: describeElement(target),
        x: stored.x,
        y: stored.y,
        width: stored.viewportWidth,
        height: stored.viewportHeight,
      });
      setPageNote(false);
      setEnhanceMessage(null);
      if (isFullscreen) {
        void exitFullscreen();
      }
    };

    const previousCursor = frameDocument.body?.style.cursor ?? "";
    if (frameDocument.body) {
      frameDocument.body.style.cursor = "crosshair";
    }
    frameDocument.addEventListener("mouseover", onMouseOver, true);
    frameDocument.addEventListener("pointerdown", swallowEvent, true);
    frameDocument.addEventListener("mousedown", swallowEvent, true);
    frameDocument.addEventListener("click", onClick, true);

    return () => {
      clearHover();
      if (frameDocument.body) {
        frameDocument.body.style.cursor = previousCursor;
      }
      frameDocument.removeEventListener("mouseover", onMouseOver, true);
      frameDocument.removeEventListener("pointerdown", swallowEvent, true);
      frameDocument.removeEventListener("mousedown", swallowEvent, true);
      frameDocument.removeEventListener("click", onClick, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [annotateMode, frameLoadTick, isFullscreen]);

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

  async function handleEnhance() {
    const textarea = bodyRef.current;
    const draft = textarea?.value.trim() ?? "";
    if (!textarea || draft.length < 3) {
      setEnhanceMessage({ tone: "error", text: "Write at least 3 characters before enhancing." });
      return;
    }

    setEnhancePending(true);
    setEnhanceMessage(null);
    try {
      const response = await enhanceCommentAction({
        conceptId,
        pageId,
        body: draft,
        targetType: pageNote ? "PAGE" : "ELEMENT",
        selector: draftElement?.selector ?? null,
        textSnippet: draftElement?.textSnippet ?? null,
      });
      if (response.ok) {
        textarea.value = response.body;
        setHasText(response.body.trim().length >= 3);
        setEnhanceMessage({
          tone: "success",
          text: response.usedFallback
            ? "Enhanced with the built-in cleanup because the AI service was unavailable."
            : "Comment enhanced. Review it before adding.",
        });
      } else {
        setEnhanceMessage({ tone: "error", text: response.error });
      }
    } catch {
      setEnhanceMessage({
        tone: "error",
        text: "The comment could not be enhanced right now. Try again shortly.",
      });
    } finally {
      setEnhancePending(false);
    }
  }

  const canComment = Boolean(pageNote || draftElement);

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

  const annotateButton = (
    <Button
      aria-pressed={annotateMode}
      onClick={() => {
        setAnnotateMode((value) => !value);
        setPageNote(false);
      }}
      size="sm"
      type="button"
      variant={annotateMode ? "primary" : "secondary"}
    >
      <MousePointerClick aria-hidden="true" className="h-4 w-4" />
      {annotateMode ? "Annotating" : "Annotate"}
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
              {annotateButton}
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
                    setDraftElement(null);
                    setAnnotateMode(false);
                  }}
                  size="sm"
                  type="button"
                  variant={pageNote ? "primary" : "secondary"}
                >
                  <FileText aria-hidden="true" className="h-4 w-4" />
                  Page note
                </Button>
                {annotateButton}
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
                {annotateMode ? (
                  <span>Hover the prototype and click the element you want to comment on.</span>
                ) : (
                  <>
                    <span className="sm:hidden">Pinch with two fingers to zoom</span>
                    <span className="hidden sm:inline">Use Fit to see the whole page, or zoom in for details.</span>
                  </>
                )}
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
            ref={frameRef}
            style={{
              flex: "0 0 auto",
              width: typeof viewport.width === "number" ? `${viewport.width}px` : viewport.width,
            }}
          >
            <iframe
              className="h-full w-full border-0 bg-white"
              onLoad={() => {
                handleIframeLoad();
                setFrameLoadTick((tick) => tick + 1);
              }}
              ref={iframeRef}
              sandbox="allow-forms allow-modals allow-popups allow-same-origin allow-scripts"
              src={iframeSrc}
              title={`Prototype preview: ${pageTitle}`}
            />
            {!frameLoaded ? (
              <div
                className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-white/70 text-muted-foreground backdrop-blur-sm"
                data-testid="prototype-frame-loading"
              >
                <Spinner size="lg" />
                <p className="text-sm font-medium">Loading prototype…</p>
              </div>
            ) : null}
            {pins.map((pin) => {
              const placement = pinPlacements[pin.id];
              if (!placement) {
                return null;
              }
              return (
                <a
                  className={cn(
                    "absolute z-20 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center text-xs font-bold text-white shadow-panel",
                    pin.targetType === "ELEMENT" ? "rounded bg-indigo-600" : "rounded-full bg-accent",
                  )}
                  data-pin-visible={placement.visible}
                  href={`#comment-${pin.id}`}
                  key={pin.id}
                  style={{
                    left: `${placement.left}px`,
                    top: `${placement.top}px`,
                    visibility: placement.visible ? "visible" : "hidden",
                  }}
                >
                  {pin.number}
                </a>
              );
            })}
            {draftHighlight ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute z-30 rounded-sm border-2 border-indigo-600 bg-indigo-500/10"
                data-testid="element-annotation-highlight"
                style={{
                  left: `${draftHighlight.left}px`,
                  top: `${draftHighlight.top}px`,
                  width: `${draftHighlight.width}px`,
                  height: `${draftHighlight.height}px`,
                  visibility: draftHighlight.visible ? "visible" : "hidden",
                }}
              />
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
            {annotateMode ? <span> · Click an element to annotate it and return</span> : null}
          </p>
        ) : null}
      </section>

      <aside className="rounded border border-border bg-background shadow-panel">
        <div className="border-b border-border p-4">
          <h2 className="font-semibold">New comment</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {pageNote
              ? "Write a whole-page note."
              : draftElement
                ? "Write feedback for the selected element."
                : annotateMode
                  ? "Click an element in the prototype to annotate it."
                  : "Use Annotate to comment on an element, or Page note for whole-page feedback."}
          </p>
        </div>
        <form action={createCommentAction} className="space-y-4 p-4">
          <input name="conceptId" type="hidden" value={conceptId} />
          <input name="pageId" type="hidden" value={pageId} />
          <input name="targetType" type="hidden" value={pageNote ? "PAGE" : "ELEMENT"} />
          <input name="x" type="hidden" value={draftElement?.x ?? 0} />
          <input name="y" type="hidden" value={draftElement?.y ?? 0} />
          <input name="viewportWidth" type="hidden" value={draftElement?.width ?? 1} />
          <input name="viewportHeight" type="hidden" value={draftElement?.height ?? 1} />
          <input name="selector" type="hidden" value={draftElement?.selector ?? ""} />
          <input name="textSnippet" type="hidden" value={draftElement?.textSnippet ?? ""} />
          {draftElement ? (
            <div
              className="rounded border border-border bg-muted/60 p-3 text-xs"
              data-testid="selected-element-chip"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium">Selected element: {draftElement.label}</p>
                <button
                  aria-label="Clear selected element"
                  className="focus-ring shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground"
                  onClick={() => setDraftElement(null)}
                  type="button"
                >
                  <X aria-hidden="true" className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-1 truncate font-mono text-muted-foreground" title={draftElement.selector}>
                {draftElement.selector}
              </p>
            </div>
          ) : null}
          <label className="block text-sm font-medium" htmlFor="body">
            Comment
          </label>
          <textarea
            className="focus-ring min-h-28 w-full rounded border border-border bg-background px-3 py-2 text-sm"
            disabled={!canComment}
            id="body"
            maxLength={4000}
            minLength={3}
            name="body"
            onChange={(event) => setHasText(event.target.value.trim().length >= 3)}
            placeholder="Describe the issue or requested change"
            ref={bodyRef}
            required
          />
          <label className="flex cursor-pointer items-center gap-2 rounded border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">
            <Paperclip aria-hidden="true" className="h-4 w-4" />
            <span>Attach image, PDF, or text file</span>
            <input
              accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain"
              className="sr-only"
              disabled={!canComment}
              name="attachment"
              type="file"
            />
          </label>
          <label className="flex cursor-pointer items-start gap-2 text-sm text-muted-foreground">
            <input
              className="mt-0.5"
              disabled={!canComment}
              name="isInternal"
              type="checkbox"
              value="on"
            />
            <span>
              Internal note{" "}
              <span className="text-xs">(hidden from guests when a share link hides internal notes)</span>
            </span>
          </label>
          <SubmitButton className="w-full" disabled={!canComment} pendingLabel="Adding comment…">
            Add comment
          </SubmitButton>
          <Button
            className="w-full"
            disabled={!canComment || !hasText || enhancePending}
            onClick={handleEnhance}
            type="button"
            variant="secondary"
          >
            {enhancePending ? (
              <Spinner label="" size="sm" />
            ) : (
              <Sparkles aria-hidden="true" className="h-4 w-4" />
            )}
            {enhancePending ? "Enhancing…" : "Enhance with AI"}
          </Button>
          {enhanceMessage ? (
            <p
              className={cn(
                "text-xs",
                enhanceMessage.tone === "error" ? "text-destructive" : "text-muted-foreground",
              )}
              data-testid="enhance-status"
              role="status"
            >
              {enhanceMessage.text}
            </p>
          ) : null}
        </form>
      </aside>
    </div>
  );
}
