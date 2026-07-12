# Page Review Management

Status: Implemented  
Added: 2026-07-12
Updated: 2026-07-12

## Purpose

Page Review Management lets workspace owners and admins curate each concept version before it is reviewed. They can arrange the page sequence, temporarily disable pages that are not ready or relevant, and enable them again without deleting files, comments, or ingestion metadata.

The saved configuration is shared by all review surfaces. Internal reviewers and guests see the same enabled pages in the same order.

## Product Rules

- Configuration belongs to a `ConceptVersion`, because different ZIP versions can contain different pages and require different review sequences.
- `ConceptPage.sortOrder` remains the single ordering field.
- A new `ConceptPage.isReviewEnabled` flag controls review availability and defaults to `true` for existing and newly ingested pages.
- Disabling a page is reversible and non-destructive. Its file, metadata, links, thumbnails, and existing comments remain stored.
- At least one page must remain enabled for a reviewable version. A version with no pages is the only valid zero-enabled state.
- The effective review entry page is the first enabled page in saved order. The ingestion-derived `entryPage` and `isEntry` values remain unchanged as source metadata.
- Reviewers cannot select, open, or create new comments on a disabled page.
- Guest links cannot list or directly load disabled HTML pages.
- Owners and admins can still see every page in the management list and can preview a disabled page from that privileged surface.
- Historical comments on disabled pages remain visible in administrative feedback views and exports. They are not silently deleted or reassigned.
- Uploading a new concept version creates a fresh configuration from ingestion order. It does not copy page visibility by filename in the first release because matching renamed pages could apply the wrong review intent.
- Saving the same configuration is idempotent. Concurrent stale saves are rejected and the manager is asked to reload instead of overwriting newer work.

## User Workflow

On `/concepts/[conceptId]`, an owner or admin selects a version and uses a **Manage pages** mode inside the Pages panel.

The manager shows:

- a drag handle and keyboard-accessible move up/down controls;
- page display name and source path;
- Enabled/Disabled switch with explicit text;
- Entry badge on the first enabled page;
- comment count and preview action;
- enabled and total page counts;
- **Save changes** and **Cancel** controls;
- unsaved-change protection when navigating away.

Rows remain in one list when disabled so they can be enabled again easily. Disabled rows are visually muted but still draggable, allowing an owner to decide where they will return in the sequence.

The first release saves the whole configuration explicitly rather than auto-saving each gesture. This makes bulk rearrangement predictable, gives the user one validation point, and permits an atomic database update.

## Review Behavior

The following surfaces use one shared page-policy service rather than duplicating Prisma filters:

- concept detail page;
- authenticated review page and its previous/next/page-count navigation;
- guest share page and guest prototype viewer;
- authenticated and guest prototype file routes for HTML documents;
- comment creation validation;
- generated `review-index.html`, when the version contains the app-generated index;
- JSON export serialization.

Non-HTML assets remain available when required by an enabled page, but every file lookup is scoped to the selected or shared version. HTML requests additionally require an enabled `ConceptPage` unless an owner/admin uses the privileged management preview.

If a URL contains a disabled or stale `pageId`, the authenticated review redirects to the first enabled page with a notice. A guest request returns the first enabled page at the shell level and `404` for a direct disabled HTML request so it does not disclose hidden page details.

## Generated Review Index

Ingestion can create `review-index.html`, which contains its own page cards. Navigation filtering alone would leave that document stale. A page record therefore needs an `isGeneratedReviewIndex` marker.

When page configuration is saved, the service rebuilds an app-generated index using enabled non-index pages in saved order, preserving the stored concept summary, page summaries, groups where available, and validated theme. The replacement object is written to a revisioned storage key before the database transaction switches the `ConceptFile` record to it. A failed render or object write leaves the previous configuration active.

Uploaded HTML that merely happens to be named `review-index.html` is not rewritten.

## Permissions And Audit

- `OWNER` and `ADMIN`: read and mutate page configuration; preview disabled pages.
- `REVIEWER`: read only the enabled ordered review set.
- Guest: read only the enabled ordered set attached to the share link's version.

Backend checks are authoritative. The mutation validates workspace ownership, concept/version relationship, page membership, exact page coverage, duplicate ids/orders, at least one enabled page, and optimistic revision.

Each successful save creates one `AuditEvent` with action `concept.pages_configured`. Metadata includes concept id, version id, prior/new enabled counts, ordered page ids, enabled-state changes, and the new revision. It must not include raw HTML or tokens.

## Data Contract

Planned Prisma changes:

- `ConceptPage.isReviewEnabled Boolean @default(true)`
- `ConceptPage.isGeneratedReviewIndex Boolean @default(false)`
- `ConceptVersion.pageConfigRevision Int @default(0)`
- `ConceptVersion.updatedAt DateTime @updatedAt`
- `ShareLink.versionId String` and relation/index so every share is version-scoped

The page configuration mutation accepts:

```ts
{
  conceptId: string;
  versionId: string;
  expectedRevision: number;
  pages: Array<{
    id: string;
    sortOrder: number;
    isReviewEnabled: boolean;
  }>;
}
```

The server normalizes `sortOrder` to contiguous zero-based values based on array position; it does not trust arbitrary numeric gaps from the client.

Existing share links must be backfilled to the version that is current during migration. New share links always capture an explicit version. This prevents a later ZIP upload from silently changing the pages behind a previously distributed link.

## Export Contract

Exports preserve all pages and historical feedback. Each page includes `isReviewEnabled`, `isGeneratedReviewIndex`, and `sortOrder`, and the concept/version section includes the effective enabled page order and configuration revision. This keeps the export lossless while allowing downstream tools to focus on the active review set.

Because this changes the serialized contract, the export schema version must be incremented with matching snapshot coverage.

## Accessibility And Responsive Requirements

- Every drag operation has Move up/Move down buttons and keyboard support.
- Switches expose page name, state, and disabled reason through accessible labels.
- Focus remains on the moved row after reordering.
- Status is not conveyed by color alone.
- On narrow screens, page metadata stacks while reorder and visibility controls remain reachable without horizontal scrolling.
- Save success, validation failure, and stale revision are announced through an `aria-live` region.

## Failure And Recovery Behavior

- Invalid payload or foreign page ids: reject with no writes.
- Last enabled page switched off: block save and identify the rule.
- Stale revision: return conflict, retain local edits, and offer reload.
- Generated-index storage failure: return failure and retain the old database configuration.
- Share link without a valid version after migration: mark unavailable and log a structured error rather than falling back across versions.
- Disabled page with historical comments: keep comments intact and show a Disabled page badge in administrative feedback.

## Verification Expectations

Required automated coverage includes service validation and transaction behavior, permission tests, version scoping, direct HTML denial, share behavior, generated-index refresh, export contract, component interactions, and Playwright flows for mouse, keyboard, reviewer, guest, and responsive layouts.

The staged execution plan and final QA evidence are in `impl-plans/page-review-management/`.
