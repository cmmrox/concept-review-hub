"use client";

import { FileText, Monitor, Paperclip, Pin, Plus, Smartphone, Tablet } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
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
  const [draftPin, setDraftPin] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [pageNote, setPageNote] = useState(false);
  const [commentMode, setCommentMode] = useState(false);
  const [viewport, setViewport] = useState(viewports[0]);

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
  }

  return (
    <div className="grid min-h-[calc(100vh-14rem)] gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section className="min-w-0 rounded border border-border bg-background shadow-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-3">
          <div>
            <p className="text-xs text-muted-foreground">Review canvas</p>
            <h2 className="font-semibold">{pageTitle}</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {viewports.map((option) => {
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
                  {option.label}
                </Button>
              );
            })}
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
          </div>
        </div>
        <div className="overflow-auto bg-muted p-3" data-testid="prototype-canvas">
          <div
            className={cn(
              "relative mx-auto h-[65dvh] max-w-full overflow-hidden bg-surface transition-[width] sm:h-[680px]",
              viewport.label !== "Desktop" && "rounded border border-border shadow-panel",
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
          <Button className="w-full" disabled={!draftPin && !pageNote} type="submit">
            Add comment
          </Button>
        </form>
      </aside>
    </div>
  );
}
