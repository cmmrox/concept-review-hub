# Stage 01 - Data And Policy Foundation

Status: Completed

## Goal

Add backward-compatible persistence and one authoritative service boundary for ordered/visible version pages before exposing management UI.

## Implementation Steps

1. Extend Prisma with `ConceptPage.isReviewEnabled`, `ConceptPage.isGeneratedReviewIndex`, `ConceptVersion.pageConfigRevision`, `ConceptVersion.updatedAt`, and a required version relation on `ShareLink`.
2. Write a migration that defaults all pages to enabled, marks only app-generated indexes using reliable ingestion evidence, and backfills every existing share link to its concept's current version. Abort migration if a share cannot be mapped instead of guessing across versions.
3. Update ingestion so new pages are enabled, generated indexes are explicitly marked, and normalized `sortOrder` is deterministic.
4. Add `page-review-policy.ts` with queries for all management pages and enabled ordered review pages, effective entry selection, HTML access checks, and mutation validation.
5. Add an owner/admin-only bulk mutation. Validate exact version membership and full page coverage, normalize order, compare `expectedRevision`, update pages and revision in one transaction, and write one audit event.
6. Update share creation to capture the current version id. Update share lookup to include only enabled pages from that version.

## Tests

- Unit: order normalization, duplicate ids, foreign ids, zero-enabled rejection, zero-page allowance, effective entry, stale revision, idempotent payload.
- Integration: defaults preserve existing visibility; version isolation; owner/admin accepted; reviewer rejected; transaction rollback; audit metadata; share-version backfill and creation.
- Browser QA: Not applicable; this stage intentionally exposes no new UI.

## Verification

```bash
npx prisma validate
npm run typecheck
npm run lint
npm run test:unit
```

## Risks

- Existing share links without a current version need a pre-migration data report and explicit remediation.
- Prisma bulk updates must remain inside one transaction; partial row updates are unacceptable.
- Do not infer generated-index ownership from filename alone.
