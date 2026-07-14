"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  savePageConfigurationAction,
} from "@/features/concepts/page-management-actions";
import type { PageManagementActionState } from "@/features/concepts/page-management-actions";
import { cn } from "@/lib/cn";

export type ManagedPage = {
  id: string;
  path: string;
  displayName: string;
  isReviewEnabled: boolean;
  commentCount: number;
};

export type ManagedVersion = {
  id: string;
  label: string;
  isCurrent: boolean;
};

const initialPageManagementActionState: PageManagementActionState = {
  status: "idle",
  message: "",
};

function pageSnapshot(pages: ManagedPage[]) {
  return JSON.stringify(
    pages.map((page) => ({ id: page.id, isReviewEnabled: page.isReviewEnabled })),
  );
}

export function PageManager({
  canManage,
  conceptId,
  initialPages,
  initialRevision,
  selectedVersionId,
  versions,
}: {
  canManage: boolean;
  conceptId: string;
  initialPages: ManagedPage[];
  initialRevision: number;
  selectedVersionId: string;
  versions: ManagedVersion[];
}) {
  const router = useRouter();
  const [actionState, setActionState] = useState(initialPageManagementActionState);
  const [isPending, startTransition] = useTransition();
  const [pages, setPages] = useState(initialPages);
  const [baseline, setBaseline] = useState(() => pageSnapshot(initialPages));
  const [revision, setRevision] = useState(initialRevision);
  const [isManaging, setIsManaging] = useState(false);
  const [draggedPageId, setDraggedPageId] = useState<string | null>(null);
  const rowRefs = useRef(new Map<string, HTMLDivElement>());

  const snapshot = useMemo(() => pageSnapshot(pages), [pages]);
  const isDirty = snapshot !== baseline;
  const enabledCount = pages.filter((page) => page.isReviewEnabled).length;
  const isValid = pages.length === 0 || enabledCount > 0;

  useEffect(() => {
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!isManaging || !isDirty) {
        return;
      }
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    const warnBeforeClientNavigation = (event: MouseEvent) => {
      if (!isManaging || !isDirty || event.defaultPrevented) {
        return;
      }
      const target = event.target;
      const link = target instanceof Element ? target.closest("a[href]") : null;
      if (link && !window.confirm("Discard unsaved page changes?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener("click", warnBeforeClientNavigation, true);
    return () => {
      window.removeEventListener("beforeunload", warnBeforeUnload);
      document.removeEventListener("click", warnBeforeClientNavigation, true);
    };
  }, [isDirty, isManaging]);

  function movePage(pageId: string, direction: -1 | 1) {
    setPages((current) => {
      const index = current.findIndex((page) => page.id === pageId);
      const destination = index + direction;
      if (index < 0 || destination < 0 || destination >= current.length) {
        return current;
      }
      const next = [...current];
      const [moved] = next.splice(index, 1);
      next.splice(destination, 0, moved);
      requestAnimationFrame(() => rowRefs.current.get(pageId)?.focus());
      return next;
    });
  }

  function moveBefore(draggedId: string, targetId: string) {
    if (draggedId === targetId) {
      return;
    }
    setPages((current) => {
      const from = current.findIndex((page) => page.id === draggedId);
      const to = current.findIndex((page) => page.id === targetId);
      if (from < 0 || to < 0) {
        return current;
      }
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }

  function cancelChanges() {
    setPages(initialPages);
    setBaseline(pageSnapshot(initialPages));
    setRevision(initialRevision);
    setIsManaging(false);
  }

  function submitConfiguration(formData: FormData) {
    startTransition(async () => {
      const result = await savePageConfigurationAction(actionState, formData);
      setActionState(result);
      if (result.status === "success" && result.revision !== undefined) {
        setBaseline(pageSnapshot(pages));
        setRevision(result.revision);
        setIsManaging(false);
        router.refresh();
      }
    });
  }

  const effectiveEntryId = pages.find((page) => page.isReviewEnabled)?.id;
  const visiblePages = canManage ? pages : pages.filter((page) => page.isReviewEnabled);

  return (
    <div>
      {versions.length > 1 ? (
        <nav aria-label="Page configuration versions" className="flex gap-2 overflow-x-auto border-b border-border p-3">
          {versions.map((version) => (
            <Button
              asChild
              className="shrink-0"
              key={version.id}
              size="sm"
              variant={version.id === selectedVersionId ? "primary" : "secondary"}
            >
              <Link
                href={`/concepts/${conceptId}?versionId=${version.id}`}
              >
                {version.label}{version.isCurrent ? " · Active configuration" : ""}
              </Link>
            </Button>
          ))}
        </nav>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
        <div>
          <h2 className="font-semibold">Pages</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {enabledCount} of {pages.length} enabled for review
          </p>
        </div>
        {canManage ? (
          isManaging ? (
            <div className="flex gap-2">
              <Button disabled={isPending} onClick={cancelChanges} size="sm" type="button" variant="secondary">
                Cancel
              </Button>
              <Button disabled={!isDirty || !isValid || isPending} form="page-configuration-form" size="sm" type="submit">
                {isPending ? <Spinner label="" size="sm" /> : null}
                {isPending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          ) : (
            <Button onClick={() => setIsManaging(true)} size="sm" type="button" variant="secondary">
              Manage pages
            </Button>
          )
        ) : null}
      </div>

      {pages.length === 0 ? (
        <div className="p-6 text-sm text-muted-foreground">
          Page records will appear after ingestion scans this ZIP.
        </div>
      ) : (
        <div className="divide-y divide-border">
          {visiblePages.map((page, index) => (
            <div
              className={cn(
                "grid gap-3 p-4 md:grid-cols-[auto_minmax(0,1fr)_120px_150px] md:items-center",
                !page.isReviewEnabled && "bg-muted/40 text-muted-foreground",
              )}
              key={page.id}
              onDragOver={isManaging ? (event) => event.preventDefault() : undefined}
              onDrop={
                isManaging
                  ? () => {
                      if (draggedPageId) {
                        moveBefore(draggedPageId, page.id);
                      }
                      setDraggedPageId(null);
                    }
                  : undefined
              }
              ref={(node) => {
                if (node) rowRefs.current.set(page.id, node);
                else rowRefs.current.delete(page.id);
              }}
              tabIndex={isManaging ? -1 : undefined}
            >
              {isManaging ? (
                <div className="flex items-center gap-1">
                  <button
                    aria-label={`Drag ${page.displayName}`}
                    className="focus-ring cursor-grab rounded p-2 hover:bg-muted"
                    draggable
                    onDragEnd={() => setDraggedPageId(null)}
                    onDragStart={() => setDraggedPageId(page.id)}
                    type="button"
                  >
                    <GripVertical aria-hidden="true" className="h-4 w-4" />
                  </button>
                  <button
                    aria-label={`Move ${page.displayName} up`}
                    className="focus-ring rounded p-2 hover:bg-muted disabled:opacity-40"
                    disabled={index === 0}
                    onClick={() => movePage(page.id, -1)}
                    type="button"
                  >
                    <ArrowUp aria-hidden="true" className="h-4 w-4" />
                  </button>
                  <button
                    aria-label={`Move ${page.displayName} down`}
                    className="focus-ring rounded p-2 hover:bg-muted disabled:opacity-40"
                    disabled={index === pages.length - 1}
                    onClick={() => movePage(page.id, 1)}
                    type="button"
                  >
                    <ArrowDown aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <span className="text-sm font-medium tabular-nums text-muted-foreground">{index + 1}</span>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-foreground">{page.displayName}</p>
                  {page.id === effectiveEntryId ? (
                    <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">Entry</span>
                  ) : null}
                  {!page.isReviewEnabled ? (
                    <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Disabled</span>
                  ) : null}
                </div>
                <p className="truncate text-sm text-muted-foreground">{page.path}</p>
              </div>
              <p className="text-sm text-muted-foreground">
                {page.commentCount} {page.commentCount === 1 ? "comment" : "comments"}
              </p>
              <div className="flex items-center justify-end gap-2">
                {isManaging ? (
                  <label className="flex min-h-9 cursor-pointer items-center gap-2 rounded border border-border px-3 text-sm font-medium text-foreground">
                    <input
                      aria-label={`${page.isReviewEnabled ? "Disable" : "Enable"} ${page.displayName}`}
                      checked={page.isReviewEnabled}
                      onChange={(event) =>
                        setPages((current) =>
                          current.map((candidate) =>
                            candidate.id === page.id
                              ? { ...candidate, isReviewEnabled: event.target.checked }
                              : candidate,
                          ),
                        )
                      }
                      type="checkbox"
                    />
                    {page.isReviewEnabled ? <Eye aria-hidden="true" className="h-4 w-4" /> : <EyeOff aria-hidden="true" className="h-4 w-4" />}
                    {page.isReviewEnabled ? "Enabled" : "Disabled"}
                  </label>
                ) : null}
                <Button asChild size="sm" variant="secondary">
                  <Link
                    href={
                      page.isReviewEnabled
                        ? `/concepts/${conceptId}/review?versionId=${selectedVersionId}&pageId=${page.id}`
                        : `/api/concepts/${conceptId}/versions/${selectedVersionId}/files/${page.path}?preview=1`
                    }
                    target={page.isReviewEnabled ? undefined : "_blank"}
                  >
                    {page.isReviewEnabled ? "Open" : "Preview"}
                  </Link>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <form action={submitConfiguration} id="page-configuration-form">
        <input
          name="payload"
          type="hidden"
          value={JSON.stringify({
            conceptId,
            versionId: selectedVersionId,
            expectedRevision: revision,
            pages: pages.map((page) => ({
              id: page.id,
              isReviewEnabled: page.isReviewEnabled,
            })),
          })}
        />
      </form>
      {!isValid ? (
        <p className="border-t border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          At least one page must remain enabled for review.
        </p>
      ) : null}
      {actionState.message ? (
        <p
          aria-live="polite"
          className={cn(
            "border-t px-4 py-3 text-sm",
            actionState.status === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-red-200 bg-red-50 text-red-700",
          )}
          role={actionState.status === "success" ? "status" : "alert"}
        >
          {actionState.message}
        </p>
      ) : null}
    </div>
  );
}
