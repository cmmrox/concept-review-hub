# BUG-01 — "Hide internal comments" share control is a dead/misleading control; reviewer notes leak to guests

- **Severity:** High (privacy expectation + misleading UI control)
- **Area:** Review commenting / Sharing
- **Status:** Fixed in QA cycle 03

## Summary

The share-link creation dialog exposes a **"Hide internal comments"** checkbox (checked
by default), the `ShareLink.hideInternalComments` column defaults to `true`, the guest
share page filters comments by `isInternal: false`, and the export includes `isInternal`.
However, **no write path anywhere in the application ever sets `Comment.isInternal = true`**:

- `createCommentAction` (`src/features/review/actions.ts`) never sets `isInternal` → DB default `false`.
- `createReplyAction` never sets it → `false`.
- Guest comments explicitly set `isInternal: false`.

Therefore every reviewer comment is `isInternal = false`, and the "Hide internal comments"
option can never hide anything. A workspace owner who shares a concept with the default
"Hide internal comments" box checked will still expose **all** internal reviewer notes to
external guests.

## Reproduction (observed during QA cycle 03)

1. As OWNER, upload a concept and open review.
2. Add a page note (reviewer comment).
3. Create a share link with permission "Can comment" (default "Hide internal comments" checked).
4. Open the `/share/<token>` page as a guest and navigate to the commented page.
5. **Observed:** the reviewer's comment body appears in the guest "Public feedback" panel.
   Expected: a control literally labelled "Hide internal comments" should be able to keep
   team-internal notes private, but it is impossible to mark any note internal.

## Root cause

The `isInternal` feature is fully wired on the **read** side but the **write** side (a UI
control to mark a comment internal, plus persistence) was never implemented.

## Fix

- Add an "Internal note (hidden from guests)" checkbox to the review comment form
  (`src/features/review/review-pin-form.tsx`).
- Parse and persist `isInternal` in `createCommentAction`
  (`src/features/review/actions.ts`).
- Defense-in-depth: also filter internal replies in the guest share query
  (`src/app/share/[token]/page.tsx`).

## Verification

- New reviewer comment marked internal is hidden from the guest share page while remaining
  visible in the internal review view.
- Non-internal comments still appear to guests.
- Regression: full unit + Playwright suites re-run green.
