# BUG-02 - Redundant ingestion rescans invalidated page ids

Status: Resolved

## Reproduction

Upload a synchronously ingested concept, immediately start another scan, then navigate using page ids captured before the rescan transaction completes.

## Expected

Review tests operate on the completed upload state.

## Actual

The rescan intentionally recreated page rows, so stale forms produced page-not-found or foreign-version validation errors.

## Resolution

Removed redundant rescans from review/share/export/collaboration setup and now wait for the upload run's `COMPLETED` state.
