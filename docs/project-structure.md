# Project Structure

```text
concept-review-hub/
  docker-compose.postgres.yml      Local development database (Postgres) service
  docker-compose.local.yml         Local development app service (hot reload)
  docker-compose.prod.yml          Production app service (external DB) + opt-in migrate
  docker-compose.qa-automation.yml Self-contained QA automation stack (db + app + Playwright)
  Dockerfile.dev                   Local development app image (hot reload)
  Dockerfile.prod                  Production app image (builder + standalone runner)
  Dockerfile.qa                    QA image with Playwright browsers
  prisma/schema.prisma        Production domain data model
  scripts/qa-stage.mjs        Stage structure validation script
  tests/e2e/                  Playwright end-to-end tests
  docs/                       Implementation and release documentation
  src/app/                    Next.js App Router routes
  src/components/             Shared app shell and UI primitives
  src/features/               Feature-specific modules by product area
  src/lib/                    Shared utilities, route helpers, env parsing, friendly page names
  src/server/                 Server-only storage, security, LLM, and thumbnail utilities
  src/types/                  Shared domain types
```

## Feature Boundaries

- `features/auth`: registration, login, sessions, password reset, route guards.
- `features/workspace`: workspaces, members, roles, invites, audit settings.
- `features/concepts`: concept library, detail pages, concept metadata.
- `features/ingestion`: ZIP upload, safe extraction, content scanner, AI navigation plan, per-page SVG thumbnails (`thumbnail-paths.ts`), and themed customer-facing review-index generation (`review-index-template.ts`) in the app process.
- `features/review`: prototype viewer, annotation overlay, comments, replies, attachments.
- `features/sharing`: share links, guest permissions, token/password handling.
- `features/export`: Claude-ready JSON export generation and download flow.

## Service Boundaries

- Next.js app: web UI, API routes, server actions, ingestion, export generation, and notifications.
- PostgreSQL: relational source of truth.
- Local filesystem storage: ZIPs, extracted assets, attachments, generated review indexes, and exports.
- Optional SMTP: direct email delivery when `SMTP_HOST` and `SMTP_PORT` are configured; otherwise email is logged.

## Route Map

| Route | Feature Area |
|---|---|
| `/login`, `/register` | `features/auth` |
| `/concepts` | `features/concepts` |
| `/concepts/upload` | `features/ingestion` |
| `/concepts/[conceptId]/ingestion` | `features/ingestion` |
| `/concepts/[conceptId]` | `features/concepts` |
| `/concepts/[conceptId]/review` | `features/review` |
| `/feedback` | `features/review` |
| `/share/[token]` | `features/sharing` |
| `/exports` | `features/export` |
| `/settings` | `features/workspace` |
