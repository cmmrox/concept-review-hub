# BUG-03 - Browser regression shared-state nondeterminism

Status: Resolved

## Reproduction

Run all stateful Playwright files with multiple workers against one PostgreSQL database, local storage root, and rate-limit store.

## Expected

Results are deterministic.

## Actual

Concurrent upload, ingestion, rate-limit, and download workflows intermittently timed out or observed intermediate state.

## Resolution

Configured the repository Playwright suite to use one worker. Feature coverage still runs against both desktop and mobile projects, while shared infrastructure mutations are serialized.
