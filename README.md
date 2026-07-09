# Concept Review Hub

Concept Review Hub is a collaborative review platform for **HTML prototype concepts**. Teams upload a ZIP of a static prototype (HTML, CSS, JS, images), and the app turns it into a reviewable experience: it safely extracts the folder, scans its pages and links, uses AI to build a navigation index when the prototype has no entry page, and lets reviewers leave pinned visual comments with image attachments. Feedback can be shared with external guests through restricted links and exported as structured JSON for AI-assisted redesign tools such as Claude Design.

The problem it solves: prototype feedback is normally scattered across screenshots, chat messages, email, and manual notes. Concept Review Hub centralizes prototype access, visual review, threaded feedback, guest sharing, and AI-assisted ingestion in one place.

## Features

- **ZIP upload & safe ingestion** — uploaded prototype folders are extracted with size/file-count limits and content scanning, then registered as concepts.
- **AI navigation index** — when a prototype lacks a single HTML entry page linking its screens, the app generates a themed, customer-facing review index. Uses the Codex SDK when configured, with a deterministic fallback so ingestion always works.
- **Per-page thumbnails** — SVG thumbnails are generated for each prototype page.
- **Visual review & commenting** — pin comments to a page, a screen area, or a specific element; attach images; capture viewport/scroll context; thread replies; track comment status (open, in progress, resolved, rejected).
- **Restricted share links** — send a single concept to external viewers via a tokenized link with optional expiry, password protection, view-only vs. comment permission, and internal-comment hiding. Guests don't need an account.
- **Structured JSON export** — export all feedback and attachment references as versioned JSON for downstream AI redesign workflows.
- **Workspaces, roles & members** — workspace membership with OWNER / ADMIN / REVIEWER roles, invitations, and audit settings.
- **Concept versions** — upload new versions of a concept while preserving prior review history.
- **Notifications & audit trail** — in-app notifications plus an audit event log for key actions.

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router, server actions), React 19, TypeScript |
| Database | PostgreSQL via Prisma 6 |
| Auth | Custom email/password sessions (argon2 hashing, session cookies) |
| Storage | Local filesystem (ZIPs, extracted assets, attachments, generated indexes, exports) |
| AI ingestion | Codex SDK (`@openai/codex-sdk`) with a deterministic fallback provider |
| Styling | Tailwind CSS, `lucide-react`, `clsx` / `tailwind-merge` |
| Validation | Zod |
| Email | Optional SMTP (logged to console when unset) |
| Testing | Playwright (e2e), Vitest (unit) |
| Packaging | Docker + Docker Compose (local / prod / QA) |

## Architecture

- **Next.js app** — web UI, API routes, server actions, ingestion, export generation, and notifications.
- **PostgreSQL** — relational source of truth (see `prisma/schema.prisma`).
- **Local filesystem storage** — ZIPs, extracted assets, attachments, generated review indexes, and exports (`LOCAL_STORAGE_ROOT`).
- **Optional SMTP** — direct email delivery when `SMTP_HOST` / `SMTP_PORT` are set; otherwise email is logged.
- **Optional Codex AI** — local Codex authentication powers AI ingestion; deterministic provider is used otherwise.

Source is organized into feature modules under `src/features/` — `auth`, `workspace`, `concepts`, `ingestion`, `review`, `sharing`, `export`, `versions`, `notifications` — with server-only utilities in `src/server/` (storage, security, LLM, thumbnails). See `docs/project-structure.md` for the full layout.

## Getting Started

Run the app directly on the host (Postgres in Docker):

```bash
cd /Users/cmmrox/Personal/Projects/Concepts/concept-review-hub
cp .env.example .env
npm install
npm run docker:postgres     # starts PostgreSQL (docker-compose.postgres.yml)
npm run db:generate
npm run dev
```

Or run everything in Docker (each service is its own compose file):

```bash
npm run docker:postgres     # local database
npm run docker:local        # app dev server (connects to Postgres over the host)
```

Application: `http://localhost:3000`

Local services:

- PostgreSQL: `localhost:55432`
- Local file storage: `./storage` for host dev, `/app/storage` in Docker

## Configuration

Copy `.env.example` to `.env` and adjust. Key variables:

| Variable | Purpose |
|---|---|
| `APP_URL` | Public base URL of the app |
| `AUTH_SECRET` | Secret used for session security (use a long random value) |
| `DATABASE_URL` | PostgreSQL connection string |
| `LOCAL_STORAGE_ROOT` | Filesystem root for uploads, assets, and exports |
| `LLM_PROVIDER` | `deterministic` (default) or `codex-sdk` |
| `CODEX_HOME` / `CODEX_MODEL` / `CODEX_TIMEOUT_MS` / `CODEX_AUTH_REQUIRED` | Codex SDK auth and behavior |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_FROM` | Optional email delivery (logged when host/port unset) |
| `MAX_ZIP_BYTES` / `MAX_EXTRACTED_BYTES` / `MAX_EXTRACTED_FILES` | Upload and extraction limits |

Codex SDK auth setup:

- Optional local AI planner: `codex login`
- Docker app auth volume: see `docs/codex-sdk-auth.md`

## QA & Testing

```bash
npm run qa:stage
npm run typecheck
npm run lint
npm run test:unit
npm run test:e2e
```

`npm run qa` runs the full gate (stage + typecheck + lint + unit + e2e).

Dockerized QA (self-contained automation stack: database, app, and Playwright):

```bash
npm run docker:qa
# equivalent to:
# docker compose -f docker-compose.qa-automation.yml up --build --abort-on-container-exit qa
```

## Production

Production deploys only the app container and connects to your existing/managed
PostgreSQL via `DATABASE_URL`:

```bash
cp .env.production.example .env.production   # set DATABASE_URL, AUTH_SECRET, etc.
npm run docker:prod:migrate                  # apply migrations (on schema changes)
npm run docker:prod                          # start the app
```

See `docs/deployment.md` for release gates, migration deployment, image build, and launch-smoke steps.

## Documentation

- Business solution document: `docs/business-solution.md`
- Implementation / stage plan: `docs/implementation-plan.md`
- Project structure: `docs/project-structure.md`
- Deployment guide: `docs/deployment.md`
- Operations: `docs/operations.md`
- QA automation plan: `docs/qa-automation.md`
- Release checklist: `docs/release-checklist.md`
- Codex SDK auth: `docs/codex-sdk-auth.md`
- Progress log: `docs/progress.md`
