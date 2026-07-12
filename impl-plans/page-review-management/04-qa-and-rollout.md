# Stage 04 - QA And Rollout

Status: Completed

## Goal

Prove backward compatibility, permission enforcement, cross-surface consistency, accessibility, and safe rollout.

## Test Matrix

| Scenario | Owner/Admin | Reviewer | Guest |
|---|---:|---:|---:|
| View enabled ordered pages | Yes | Yes | Yes |
| Manage order/visibility | Yes | No | No |
| Preview disabled page | Yes | No | No |
| Directly load disabled HTML | Preview only | No | No |
| View historical disabled-page feedback | Yes | Per feedback policy | No |
| Comment on disabled page | No | No | No |

Additional cases:

- existing version after migration behaves exactly as before because all pages are enabled;
- configurations do not leak across two versions with overlapping paths;
- an existing share opens the deterministically backfilled version;
- a new upload does not alter a distributed version-pinned share;
- simultaneous admins produce one successful save and one conflict;
- generated and user-authored index files are handled differently;
- zero-page, one-page, many-page, duplicate-title, and large-page-list concepts;
- desktop, tablet, and mobile layouts; mouse, touch, and keyboard interactions;
- direct route tampering with foreign workspace, concept, version, and page ids.

## Execution

1. Run migration against a production-like data copy and record share-link backfill counts.
2. Run unit, integration, route, and component suites.
3. Run Playwright as owner, admin, reviewer, view-only guest, and commenting guest.
4. Run accessibility checks on management and review navigation.
5. Run full regression for ingestion, version upload, comments, sharing, export, and security.
6. Update `docs/page-review-management.md`, this status board, QA evidence, and release checklist with actual results.

## Verification

```bash
npm run qa:stage
npm run typecheck
npm run lint
npm run test:unit
npm run test:e2e
npm run build
```

Use `npm run docker:qa` for the final production-like pass.

## Rollout And Rollback

- Deploy additive migration and code together with all existing pages enabled by default.
- Monitor configuration-save failures, stale conflicts, denied HTML requests, share-link version resolution, and generated-index rebuild errors.
- A UI feature flag may hide management controls during rollout, but backend defaults and version scoping remain active.
- Rollback should hide the UI and stop new mutations first. Do not drop visibility/order data or unpin share versions during an application rollback.

## Exit Criteria

- Full required commands pass.
- No disabled page is reachable by reviewer or guest test paths.
- No page, comment, or share-link data is lost in migration tests.
- Cross-version and concurrent-save tests pass.
- Final QA evidence and release recommendation are recorded in the plan README.
