# QA Cycle 02

Cycle type: Feature QA  
Feature: Concept deletion  
Date: 2026-07-12  
Release recommendation: Pass

## Scope

- Owner/admin destructive workflow and exact database-title confirmation.
- Reviewer control absence.
- Concept relational graph cleanup.
- Explicit export, notification, and related-audit cleanup.
- Concept-prefix and generated-export filesystem cleanup.
- Desktop/mobile responsive behavior and full application regression.

## Results

- `npx prisma validate`: passed.
- `npm run qa:stage`: passed.
- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm run test:unit`: 40 passed.
- `npm run build`: passed.
- Focused Playwright (`concept-deletion.spec.ts`): 4 passed across desktop and mobile.
- Full Playwright with `LLM_PROVIDER=deterministic` and `CODEX_AUTH_REQUIRED=false`: 72 passed,
  8 intentionally skipped, 0 failed.

## Execution Note

An initial full-suite attempt reused the user's existing port-3000 development server, configured
with `LLM_PROVIDER=codex-sdk` and `CODEX_AUTH_REQUIRED=true`. Twenty-six upload-dependent cases
timed out at their deterministic 5-second redirect assertion, although database inspection showed
the uploads subsequently completed. A clean production server on port 3002 with the documented
deterministic provider passed every non-skipped case. See
`bugs/BUG-01-qa-server-provider-mismatch.md`.

## Evidence Summary

- Invalid confirmation was force-submitted past the client disabled state and rejected by the
  server without deleting data.
- A populated concept with version/page/file/comment/reply/attachment/share/export/notification/
  audit data was deleted through the UI and every expected row was verified absent.
- The canonical concept directory and out-of-prefix export file were verified absent.
- Exactly one minimal deletion audit event remained.
- The dedicated feature passed at 1440x900 and Pixel 5 viewport sizes.
