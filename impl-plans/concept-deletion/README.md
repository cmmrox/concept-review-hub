# Concept Deletion Implementation Plan

Status: Completed  
Added: 2026-07-12  
Updated: 2026-07-12  
Owning design: `docs/concept-deletion.md`

## Outcome

Owners and admins can permanently delete a workspace-owned concept after exact-title confirmation.
The operation removes its complete database graph and local-storage artifacts, including records
and files outside the normal cascade/prefix boundaries.

## Completed Slice

- Added workspace-scoped deletion orchestration and explicit exceptional-record cleanup.
- Added safe local object/prefix deletion helpers.
- Added an owner/admin-only danger zone with database-backed title confirmation.
- Added library success feedback and a minimal deletion audit event.
- Added master QA cases and Playwright cleanup verification.

## Active File Map

- `src/features/concepts/deletion.ts`
- `src/features/concepts/deletion-actions.ts`
- `src/features/concepts/delete-concept-form.tsx`
- `src/server/storage/objects.ts`
- `src/app/(app)/concepts/[conceptId]/page.tsx`
- `src/app/(app)/concepts/page.tsx`
- `tests/e2e/concept-deletion.spec.ts`
- `qa-automation/concept-deletion/test-cases.md`

## Acceptance And Verification

- Authorization is authoritative on the server and scoped to the active workspace.
- Confirmation must equal the database title, not a client-provided title.
- Cascaded and non-cascaded concept data are removed.
- Concept and export storage objects are removed.
- One minimal deletion audit event remains.
- `npm run qa:stage`, typecheck, lint, unit tests, build, and focused/full Playwright results are
  recorded in the QA cycle report.

## Final QA Report

Result: Passed on 2026-07-12.

- Structural/static: Prisma validation, `npm run qa:stage`, typecheck, lint, and production build
  passed.
- Unit: all 40 tests passed.
- Feature browser QA: 4/4 passed across desktop Chromium and mobile Chrome, covering complete
  database/filesystem cleanup, invalid-confirmation tampering, success feedback, and reviewer UI
  restrictions.
- Full regression: 72 passed and 8 pre-existing intentional skips across both browser projects.
- The first regression attempt reused a Codex-backed development server and produced 26 upload
  timeout failures. Rerunning against the documented deterministic QA provider passed those same
  cases; this was an execution-environment mismatch, not a product failure.
- Known gaps: none for the implemented deletion scope.
