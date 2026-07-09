# Release Checklist

Use this checklist before marking any stage production-ready.

## Build And Test

- [x] Dependencies installed from lockfile.
- [x] `npm run qa:stage` passes.
- [x] `npm run typecheck` passes.
- [x] `npm run lint` passes.
- [x] `npm run test:e2e` passes.
- [x] Dockerized QA passes where relevant.
- [x] Database migrations apply cleanly from empty DB.
- [x] App and Postgres containers start cleanly.

## Security

- [x] Auth routes are protected.
- [x] Passwords are hashed.
- [x] Share tokens are stored only as hashes.
- [x] Uploaded ZIPs are size-limited and path traversal safe.
- [x] Blocked file types are rejected.
- [x] Prototype preview route uses sandbox/CSP controls.
- [x] Comment rendering is sanitized.
- [x] Rate limits cover auth, uploads, comments, share links, and export.
- [x] Audit events exist for sensitive actions.

## Product QA

- [x] Auth flow matches login/register mockup.
- [x] Dashboard matches concept library mockup.
- [x] Upload and ingestion flow matches upload and AI review mockups.
- [x] Viewer and comment workflow match review mockups.
- [x] Share link flow matches share and guest mockups.
- [x] JSON export flow matches export mockup.
- [x] Settings flow matches workspace settings mockup.
- [x] Mobile concept library and mobile review are responsive.

## Operations

- [x] Required environment variables documented.
- [x] Backup and restore process documented.
- [x] Local storage backup and retention policy documented.
- [x] Health/readiness endpoints available.
- [x] Logs include enough context for support.
- [x] Deployment rollback path documented.
