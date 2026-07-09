# Deployment Guide

This guide defines the production release path for Concept Review Hub.

## Release Gates

Every release candidate must pass:

```bash
npm ci
npx prisma validate
npx prisma migrate deploy
npm run qa:release
npm run qa
npm run build
npm audit --omit=dev
docker compose -f docker-compose.prod.yml config
```

For containerized verification, run:

```bash
npm run docker:qa
```

## Environment Promotion

Use separate environments for development, staging, and production.

Required production variables:

- `APP_URL`
- `AUTH_SECRET`
- `DATABASE_URL`
- `LOCAL_STORAGE_ROOT`
- `SMTP_FROM`
- `LLM_PROVIDER`
- `CODEX_HOME`
- `CODEX_MODEL`
- `CODEX_TIMEOUT_MS`
- `CODEX_AUTH_REQUIRED`
- `MAX_ZIP_BYTES`
- `MAX_EXTRACTED_BYTES`
- `MAX_EXTRACTED_FILES`

Optional production variables:

- `SMTP_HOST`
- `SMTP_PORT`

## Migration Deployment

Production runs an already-existing PostgreSQL; only the app is deployed. Apply
migrations against that external database before starting the new app image.

Option A — from a machine with the repo and Node toolchain:

```bash
npx prisma validate
npx prisma migrate deploy
```

Option B — via the opt-in one-shot migrate service (uses the production build image,
so no separate toolchain is needed on the host):

```bash
cp .env.production.example .env.production   # then set the real DATABASE_URL and secrets
npm run docker:prod:migrate
# equivalent to:
# docker compose -f docker-compose.prod.yml --profile migrate run --rm migrate
```

Local Docker QA uses `npm run qa:docker:setup` to baseline an existing local QA schema when needed and then run `prisma migrate deploy`.

## Image Build

`Dockerfile.prod` builds a standalone Next.js runner. Build the runtime image with:

```bash
docker build -f Dockerfile.prod --target runner -t concept-review-hub:release .
```

Or build and run through Compose (connects to your existing PostgreSQL via
`DATABASE_URL` in `.env.production`):

```bash
npm run docker:prod
# equivalent to:
# docker compose -f docker-compose.prod.yml up -d --build
```

Deploy only the app container; point `DATABASE_URL` at your existing/managed
PostgreSQL. Mount persistent storage at `LOCAL_STORAGE_ROOT`.

## Codex SDK Auth

AI-assisted ingestion uses the Codex SDK with local Codex authentication.

Before enabling `LLM_PROVIDER=codex-sdk`, complete `docs/codex-sdk-auth.md` and verify:

```bash
npm run qa:codex-auth
```

Deploy Codex auth only to trusted private app hosts. Never expose `CODEX_HOME` contents through the browser, logs, exports, or database records.

## Rollback

Rollback requirements:

- Keep the previous application image available.
- Keep database backups and local storage snapshots enabled.
- Do not roll back database schema destructively without a restore plan.
- Verify `/api/ready` after rollback.
- Run a smoke pass for login, concept library, upload, review, share, export, and settings.

## Launch Smoke

After deployment:

1. Open `/api/health`.
2. Open `/api/ready`.
3. Register or log in to a staging workspace.
4. Upload and ingest a small ZIP.
5. Confirm the ingestion review page shows `AI: codex-sdk`.
6. Add a review comment.
7. Create a share link.
8. Generate an export.
9. Open settings and verify dependency status.
