# QA Automation Plan

QA is part of every task, not a final cleanup step.

## Required Checks Per Task

```bash
npm run qa:stage
npm run typecheck
npm run lint
npm run test:e2e
```

When a task touches database, local storage, or email behavior, also run the local database service:

```bash
npm run docker:postgres
```

When the task must be validated inside containers, run the self-contained QA automation stack:

```bash
npm run docker:qa
# equivalent to:
# docker compose -f docker-compose.qa-automation.yml up --build --abort-on-container-exit qa
```

## Playwright Test Naming

- `stage-00-foundation.spec.ts`
- `auth.spec.ts`
- `concept-library.spec.ts`
- `upload.spec.ts`
- `ingestion-review.spec.ts`
- `viewer.spec.ts`
- `feedback.spec.ts`
- `share-settings.spec.ts`
- `guest-share.spec.ts`
- `export.spec.ts`
- `settings.spec.ts`
- `security.spec.ts`
- `accessibility.spec.ts`

## Test Data Strategy

- Use seeded workspaces/users for authenticated flows.
- Use small ZIP fixtures for happy-path ingestion.
- Use malicious ZIP fixtures for path traversal, blocked extensions, oversized files, and broken links.
- Use deterministic prototype fixtures for annotation coordinates and selector capture.
- Use local-storage cleanup after tests.
- Use isolated test data names with a timestamp or test id.

## QA Evidence Required In Future Stage Summaries

Each completed stage summary should include:

- commands run
- app URL tested
- Docker services used
- Playwright specs added/updated
- failures found and fixes applied
- known limitations or intentionally deferred items
