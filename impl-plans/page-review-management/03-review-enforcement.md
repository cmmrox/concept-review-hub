# Stage 03 - Review Surface Enforcement

Status: Completed

## Goal

Make the saved page policy authoritative for authenticated review, guest share, HTML access, comments, generated indexes, and exports.

## Implementation Steps

1. Replace direct page queries in concept detail, review, and share surfaces with the policy service.
2. Make authenticated navigation, page count, entry fallback, previous/next behavior, and selected-page validation use enabled ordered pages.
3. Make guest shares load only their pinned version and pass only enabled ordered pages to `SharePrototypeViewer`.
4. Scope both prototype file routes to the resolved version. For HTML, require an enabled page; allow a separate owner/admin management-preview path. Keep assets version-scoped but available to enabled pages.
5. Ensure relative navigation inside prototype HTML remains on the resolved version. Prefer version-qualified file URLs or safe response rewriting rather than falling back to whichever version is current.
6. Reject authenticated and guest comment creation for disabled pages even if a stale form is submitted.
7. Rebuild only app-generated `review-index.html` using enabled non-index pages in saved order. Write a revisioned object first and switch its file record in the successful configuration transaction.
8. Extend export output with page visibility/order, effective review order, version id, and revision. Preserve disabled pages and historical comments and increment the export schema version.
9. Show a Disabled page badge anywhere historical comments from disabled pages are administratively listed.

## Tests

- Unit: review-index enabled-page filtering and order; export snapshot/contract.
- Route/security: direct disabled HTML denied; assets remain available; foreign version denied; reviewer preview denied; owner preview accepted.
- Integration: stale/disabled `pageId` fallback; disabled comment submission rejected; share pinning; old-version isolation.
- Playwright: reviewer sequence, guest sequence, previous/next boundaries, disabled direct URL, generated index cards, comment preservation, export fields.

## Verification

```bash
npm run typecheck
npm run lint
npm run test:unit
npx playwright test tests/e2e/review.spec.ts tests/e2e/share.spec.ts tests/e2e/security.spec.ts tests/e2e/export.spec.ts
```

## Risks

- Filtering only the React navigation is insufficient because iframe links and direct file URLs can bypass it.
- Current guest file lookup is not version-scoped; this must be fixed before claiming hidden pages are unavailable.
- Storage and database changes need failure ordering that never publishes a configuration with a stale generated index.
