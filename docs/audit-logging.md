# Audit Logging

Added: 2026-07-12  
Updated: 2026-07-12

Every user-visible action writes an event to the append-only `AuditEvent` table through the
typed helpers in `src/features/audit/log.ts`. The `AUDIT_ACTIONS` catalog is the single source of
action names; adding a new action means extending the catalog, which keeps event names consistent
and searchable.

## Coverage

- Account activity: `user.registered`, `user.logged_in`, `user.login_failed`, `user.logged_out`.
- Workspace administration: workspace creation, invitations, member role changes, member removal,
  limit changes.
- Concept lifecycle: upload, ingestion completion, review-index approval, version upload, page
  configuration, deletion.
- Review activity: comments, replies, comment status changes, notification reads.
- Sharing: link creation, revocation, unlock, failed password attempts, guest comments, and share
  page visits.
- Exports: export completion and downloads.

Mutations record events inside the same database transaction (`recordAuditEvent(tx, …)`), so an
action and its audit trail commit or roll back together. Read paths (share visits, downloads,
login bookkeeping) use `tryRecordAuditEvent`, which logs a structured error instead of failing the
user's request if the insert fails.

## Immutability

Audit rows are never updated or deleted by application code. Deleting a concept keeps every prior
event that references it and appends a `concept.deleted` event capturing the actor, concept id,
title, slug, and page/comment/version/export counts.

## Performance and pagination

The workspace audit log on `/settings` uses keyset (cursor) pagination ordered by
`(createdAt DESC, id DESC)` with 50 events per page. Cursors encode the last row of the previous
page, so deep pages never perform OFFSET scans and no COUNT query runs on large tables. Queries
are backed by the `(workspaceId, createdAt)` and `(workspaceId, entityType, createdAt)` indexes;
the entity filter uses exact values matching what call sites store. Metadata containing token,
password, hash, or secret keys is redacted before display.
