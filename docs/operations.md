# Operations Runbook

This runbook covers the production operations required before launch: dependency readiness, backups, restores, and retention.

## Readiness

- `GET /api/health` is the lightweight liveness endpoint for the application process.
- `GET /api/ready` checks Postgres and local filesystem storage and returns `503` if either dependency is degraded.
- Docker local development readiness should show the app and Postgres as healthy with `docker compose ps`.
- Codex SDK readiness for AI ingestion is checked separately with `npm run qa:codex-auth`; do not include Codex auth contents in health endpoint responses.

## Database Backup

Production Postgres must have scheduled backups before handling customer data.

Recommended baseline:

```bash
pg_dump "$DATABASE_URL" --format=custom --file="concept-review-hub-$(date +%Y%m%d%H%M%S).dump"
```

Operational requirements:

- Run automated backups at least daily.
- Store backups outside the primary database host.
- Encrypt backup storage.
- Keep at least 30 days of point-in-time recovery or daily snapshots.
- Run a restore drill before every production launch and after schema-heavy releases.

## Database Restore Drill

Restore into a staging database, never directly over production:

```bash
pg_restore --clean --if-exists --dbname "$STAGING_DATABASE_URL" concept-review-hub-latest.dump
npx prisma migrate deploy
npm run qa:stage
```

Acceptance criteria:

- Application boots against the restored staging database.
- Workspace settings, concepts, comments, share links, notifications, exports, and audit logs are readable.
- `GET /api/ready` reports healthy dependencies.

## Local Storage Backup

Local storage contains original ZIP uploads, extracted prototype files, comment attachments, and generated export JSON.

Recommended baseline:

- Mount `LOCAL_STORAGE_ROOT` on a persistent disk or volume.
- Snapshot that volume on the same cadence as the database.
- Encrypt the disk or backup destination.
- Keep object keys scoped by workspace and concept.
- Serve stored files only through authenticated app routes or approved share routes.

## Retention Policy

Default retention targets:

- Original ZIP uploads: retain while the concept exists.
- Extracted prototype files: retain while the related concept version exists.
- Comment attachments: retain while the comment exists.
- Export JSON: retain for 90 days unless an admin regenerates or deletes it earlier.
- Audit events: retain for at least 1 year.
- Notifications: retain unread records until read; retain read records for 90 days.

Retention cleanup can run as an app maintenance task or operational script. Do not apply automatic deletion to original uploads, extracted versions, comments, or audit evidence without a reviewed data-retention policy.

## Incident Checks

When dependency readiness fails:

1. Check `/api/ready` to identify the degraded dependency.
2. Check Docker or platform service health.
3. Verify database connectivity and migration state.
4. Verify `LOCAL_STORAGE_ROOT` exists and is readable/writable by the app process.
5. For failed AI ingestion only, verify `CODEX_HOME` and Codex login state without printing auth file contents.
6. Record the incident and remediation in the audit or operations tracker.
