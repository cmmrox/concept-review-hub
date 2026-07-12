# Audit Feature

Central place for the immutable workspace audit trail.

- `log.ts` — the typed `AUDIT_ACTIONS` catalog plus `recordAuditEvent` (write inside a
  transaction alongside the mutation it describes) and `tryRecordAuditEvent` (read paths such as
  share visits and downloads, where logging must never break the request).
- `queries.ts` — `listAuditEvents`, a keyset-paginated query ordered by `(createdAt, id)`
  descending. Cursors encode the last row so deep pages never use OFFSET or COUNT scans.

Audit events are append-only: mutations must never update or delete rows in `AuditEvent`, even
when the entity they describe is deleted. Metadata must never contain secrets, tokens, or
password material; the settings UI additionally redacts suspicious keys before display.
