# Audit Logging Master Test Cases

Updated: 2026-07-12

## AL-001 Account activity capture

Register a new user, log out, attempt a login with a wrong password, then log in correctly.

Expected: `user.registered`, `workspace.created`, `user.logged_out`, `user.login_failed`
(metadata includes the email and `invalid-password` reason), and `user.logged_in` events exist for
the user, in that order, each with `entityType: user` and the user id as `entityId`.

## AL-002 Full action coverage

Exercise upload, ingestion, page configuration, comment/reply/status, share link create/unlock/
revoke/guest comment/visit, export create/download, notification read, member role change, limit
change, and deletion.

Expected: each action writes exactly one event whose action name is in the `AUDIT_ACTIONS`
catalog, with the acting user attributed (or System for unauthenticated/system paths).

## AL-003 Keyset pagination

Seed more than 50 events. Load `/settings`.

Expected: exactly 50 rows newest-first plus an "Older events →" control. Following it shows the
remaining rows continuing exactly where page one ended (no gaps, no duplicates), an
"End of history" marker, and a "← Newest events" link back. Filters are preserved across pages.

## AL-004 Cursor robustness

Load `/settings?cursor=<garbage>`.

Expected: the page renders the first page without an error.

## AL-005 Filters

Filter by entity (values match stored entity types such as `user`, `Comment`, `ShareLink`,
`ExportRecord`, `Notification`), by action substring, and by actor name/email search, alone and
combined.

Expected: only matching rows return; combined filters intersect.

## AL-006 Immutability and redaction

Delete a concept that has audit history. Verify prior events referencing it remain. Verify
metadata containing token/password/hash/secret keys renders as `[redacted]`.

## AL-007 Authorization

Reviewers must not reach `/settings` (and therefore the audit log); owners and admins can.

## AL-008 Non-blocking read-path logging

With the database reachable, share visits, export downloads, login bookkeeping, and notification
reads each append events; a failure to write these events must never fail the user request
(verified by code path using `tryRecordAuditEvent`).
