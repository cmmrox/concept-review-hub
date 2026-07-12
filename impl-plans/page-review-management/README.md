# Page Review Management Implementation Plan

Status: Completed  
Added: 2026-07-12  
Updated: 2026-07-12  
Owning design: `docs/page-review-management.md`

## Outcome

Owners and admins can persist an ordered, reversible set of review pages for each concept version. Authenticated reviewers and share-link guests see and can access only that set, in the saved order, without losing hidden-page data or historical feedback.

## Stage Status

| Stage | Scope | Status |
|---|---|---|
| [01 - Data and policy foundation](01-data-and-policy.md) | Prisma migration, page-policy service, permissions, audit, version-scoped shares | Completed |
| [02 - Management experience](02-management-ui.md) | Accessible reorder/enable UI, atomic save, conflict and unsaved states | Completed |
| [03 - Review surface enforcement](03-review-enforcement.md) | Internal review, guest share, file routes, comments, generated index, export | Completed |
| [04 - QA and rollout](04-qa-and-rollout.md) | Unit/integration/component/E2E coverage, migration checks, release verification | Completed |

## Recommended Delivery Order

Stages should be delivered in order. Stage 1 is safe to deploy before the UI because defaults preserve current behavior. Stage 2 exposes management only after the mutation and audit boundary exist. Stage 3 makes the saved policy authoritative on every consumer. Stage 4 completes regression and release evidence.

Do not release Stage 2 to users without Stage 3 in the same product release: showing a Disabled state while guest or raw routes still expose the page would violate the feature promise.

## Active File Map

Expected files, adjusted during implementation if existing patterns make a different boundary clearer:

- `prisma/schema.prisma`
- `prisma/migrations/<timestamp>_page_review_management/migration.sql`
- `src/features/concepts/page-review-policy.ts`
- `src/features/concepts/page-management-actions.ts`
- `src/features/concepts/page-manager.tsx`
- `src/app/(app)/concepts/[conceptId]/page.tsx`
- `src/app/(app)/concepts/[conceptId]/review/page.tsx`
- `src/features/sharing/access.ts`
- `src/features/sharing/actions.ts`
- `src/app/share/[token]/page.tsx`
- `src/app/api/concepts/[conceptId]/files/[...filePath]/route.ts`
- `src/app/api/share/[token]/files/[...filePath]/route.ts`
- `src/features/ingestion/processor.ts`
- `src/features/ingestion/review-index-template.ts`
- `src/features/export/builder.ts`
- `tests/unit/concepts/page-review-policy.test.ts`
- `tests/e2e/review.spec.ts`
- `tests/e2e/share.spec.ts`
- `tests/e2e/export.spec.ts`
- `tests/e2e/security.spec.ts`
- `tests/e2e/page-management.spec.ts`

## Final Acceptance Criteria

- Owner/admin can reorder, disable, re-enable, cancel, and save page settings for a selected version.
- Configuration survives refresh and is isolated between versions.
- Reviewer and guest navigation uses the identical enabled ordered set.
- Disabled HTML cannot be loaded through review/share direct routes.
- At least one page remains enabled when a version contains pages.
- Existing comments and files are preserved.
- Generated indexes and exports reflect the configuration without rewriting user-authored HTML.
- Old share links are deterministically version-scoped during migration.
- Audit records and stale-write protection are verified.
- Keyboard and mobile management flows pass.
- `npm run qa:stage`, `npm run typecheck`, `npm run lint`, `npm run test:unit`, and the in-scope Playwright suite pass.

## Final QA Report

Result: Passed on 2026-07-12.

- Database: both page-management and export-1.1 migrations applied successfully to local PostgreSQL.
- Structural/static: `npm run qa:stage`, `npm run typecheck`, `npm run lint`, and `npm run build` passed.
- Unit: 40 tests passed, including order normalization, idempotency, validation, effective entry selection, and generated-index filtering.
- Feature browser QA: page management and generated-index refresh passed on desktop Chromium and mobile Chrome.
- Full browser regression: 68 passed and 8 intentionally skipped; no failures. The skipped cases were pre-existing explicitly skipped security/gym scenarios.
- Roles: owner management and reviewer read-only behavior verified; guest enabled-page ordering verified.
- Routes: authenticated and shared disabled HTML denial verified, including version-qualified file serving.
- Happy paths: reorder, disable, persist, guest review, re-enable, generated-index rebuild, and export schema 1.1 verified.
- Negative paths: last-enabled validation, foreign/missing/duplicate page validation, direct disabled route denial, and reviewer control absence covered.
- Responsive: dedicated feature flow passed at 1440x900 and Pixel 5 viewport.
- Known gaps: none for the planned feature scope.
