# Build Progress

This file records completed implementation stages and the verification evidence from the current worktree.

## Completed: Stage 0 - Foundation, Structure, And QA Harness

Deliverables:

- Next.js TypeScript project structure.
- Docker Compose services for the app and Postgres.
- Prisma domain schema.
- QA stage script and Playwright foundation smoke tests.
- Production implementation plan and release checklist.

Verification:

- `npm run qa` passed.
- `npm run build` passed.
- `npx prisma validate` passed.
- Docker Postgres healthy.

## Completed: Stage 1 - Authentication, Workspace, And RBAC

Deliverables:

- Database-backed users, sessions, workspaces, workspace members, and invitations.
- Argon2 password hashing.
- Secure HTTP-only session cookie with hashed session token in the database.
- Registration creates owner workspace membership and audit event.
- Login/logout actions.
- Middleware and server-side route protection.
- Role-aware navigation and server-side owner/admin guards.
- Settings page member list, invitation form, pending invitations, and audit events.
- Mobile bottom navigation for app routes.

Verification:

- `tests/e2e/auth.spec.ts` covers:
  - owner registration, workspace creation, logout, login
  - duplicate registration rejection
  - weak password rejection
  - owner invitation creation
  - reviewer blocked from owner/admin routes
- Full suite passed with 18 tests before Stage 2 and 22 tests after Stage 2.

## Completed: Stage 2 - Concept Library, ZIP Upload, And Storage Intake

Deliverables:

- Workspace-scoped concept dashboard backed by Postgres.
- Search and status filters.
- Empty state for new workspaces.
- ZIP upload form with concept name and file validation.
- Server action upload path for owner/admin users.
- Original ZIP stored on the local filesystem storage volume.
- Concept records created with `PROCESSING` status.
- AI ingestion run record created as `QUEUED`.
- Ingestion runs in-process during the upload server action.
- Upload audit event created.
- Concept detail page reads real concept and latest ingestion status from the database.

Verification:

- `tests/e2e/upload.spec.ts` covers:
  - owner uploads a real generated ZIP fixture
  - concept detail shows `Processing`
  - ingestion run shows `QUEUED`
  - dashboard lists uploaded concept
  - processing status filter finds uploaded concept
  - non-ZIP upload is rejected
- Latest full gate:
  - `npm run qa` passed: 22 Playwright tests across desktop and mobile.
  - `npm run build` passed.
  - `npm audit --omit=dev` found 0 vulnerabilities.
  - `npx prisma validate` passed.
  - Docker Postgres was healthy.

## Completed: Stage 3 - Deterministic Ingestion, AI Navigation, And Review Index

Deliverables:

- ZIP extraction path with ZIP Slip protection and allowed-file policy checks.
- Original ZIP retrieval from local filesystem storage.
- Extracted prototype files persisted back to local filesystem storage.
- `concept_files`, `concept_pages`, and `concept_links` populated from the uploaded archive.
- HTML parsing for page titles, anchors, internal links, broken links, and orphan pages.
- Deterministic entry page selection for common prototype entry files.
- Generated `review-index.html` when navigation is incomplete or a strong entry page cannot be trusted.
- Concept status transitions to `READY`, `NEEDS_REVIEW`, or `FAILED`.
- Ingestion run status transitions with structured navigation plan output.
- Owner/admin ingestion review screen with warnings, page/link summaries, rerun action, and review-index approval.
- In-process ingestion pipeline invoked from the upload server action.
- Audit events for completed ingestion and review-index approval.

Verification:

- `tests/e2e/ingestion.spec.ts` covers:
  - connected ZIP upload ingestion
  - extracted page detection
  - ready status transition
  - completed ingestion run
  - weak navigation detection
  - orphan and broken link warning display
  - generated review-index recommendation
  - review-index approval to ready state
- Latest full gate:
  - `npm run qa` passed: 26 Playwright tests across desktop and mobile.
  - `npm run build` passed.
  - `npm audit --omit=dev` found 0 vulnerabilities.
  - `npx prisma validate` passed.
  - Docker Postgres was healthy.

## Completed: Stage 4 - Secure Prototype Viewer, Review Pins, Comments, And Attachments

Deliverables:

- Authenticated prototype file route backed by local filesystem storage.
- Workspace-scoped access checks for prototype HTML, CSS, JavaScript, images, and other allowed assets.
- Iframe-based prototype viewer with sandbox and controlled content security policy.
- Page selector for ingested prototype pages.
- Viewer toolbar with desktop, tablet, and mobile viewport modes.
- Coordinate-based area pins with stored viewport dimensions.
- Whole-page comments without coordinate pins.
- Threaded comment replies.
- Comment status workflow for owner/admin users: Open, In progress, Resolved, Rejected.
- Attachment upload for comments with local filesystem storage persistence.
- Attachment MIME and size validation with user-visible errors.
- Review audit events for comments, replies, and status changes.
- Concept detail and ingestion pages link directly into review flows.
- Stage QA script now requires the review Playwright suite.

Verification:

- `tests/e2e/review.spec.ts` covers:
  - secure prototype rendering in the iframe
  - prototype asset loading from extracted ZIP files
  - viewport switching to mobile frame
  - area pin placement
  - comment creation
  - attachment upload and display
  - threaded replies
  - owner/admin status transition to resolved
  - whole-page comments
  - unsupported attachment rejection without comment creation
- Latest full gate:
  - `npm run qa` passed: 30 Playwright tests across desktop and mobile.
  - `npm run build` passed.
  - `npm audit --omit=dev` found 0 vulnerabilities.
  - `npx prisma validate` passed.
  - Docker Postgres was healthy.

## Completed: Stage 5 - Share Links And Guest Review

Deliverables:

- Owner/admin share-link management on concept detail.
- Share-link creation with permission, expiry, optional password, and hide-internal-comments setting.
- Raw share tokens are shown only immediately after creation.
- Database stores hashed share tokens and hashed share passwords only.
- Share-link revocation workflow.
- Guest `/share/:token` route with invalid, expired, and revoked link handling.
- Password gate for protected links using HTTP-only unlock cookie.
- Guest-scoped responsive prototype viewer for a single concept.
- Fit-to-view, 10%-200% zoom, 100% reset, and visible zoom percentage in standard and fullscreen modes.
- Two-finger pinch zoom inside the concept on touch devices, with responsive mobile fullscreen controls.
- Guest object-serving API route for shared prototype files.
- View-only share mode.
- Comment-enabled share mode with guest name prompt.
- Guest comments stored as public comments and scoped to the shared concept/page.
- Internal comments hidden from guest routes when configured.
- Audit events for share creation, revocation, password unlock, password failure, guest visit, and guest comment creation.
- Stage QA script now requires the share Playwright suite.

Verification:

- `tests/e2e/share.spec.ts` covers:
  - owner/admin creates a password-protected comment link
  - guest wrong-password rejection
  - guest password unlock
  - shared prototype iframe rendering from guest file route
  - tall-page Fit mode, zoom in/out, and 100% reset
  - mobile two-finger pinch zoom and narrow fullscreen toolbar layout
  - desktop and mobile fullscreen page navigation
  - guest public comment creation
  - view-only links hiding the guest composer
  - revoked links becoming unavailable
  - guest route staying outside the workspace shell
- Latest full gate:
  - `npm run qa` passed: 34 Playwright tests across desktop and mobile.
  - `npm run build` passed.
  - `npm audit --omit=dev` found 0 vulnerabilities.
  - `npx prisma validate` passed.
  - Docker Postgres was healthy.

## Completed: Stage 6 - Claude-Ready JSON Export

Deliverables:

- Stable versioned export schema at `1.0`.
- Server-only export builder for concept-scoped exports.
- Claude-specific instructions embedded in every export package.
- Export package includes concept metadata, files, pages, comments, targets, replies, attachment storage references, links, share-link metadata, and ingestion reports according to selected toggles.
- BigInt and Date values serialized into JSON-safe values.
- Export generation server action restricted to owner/admin roles.
- Export records transition through running/completed/failed states.
- Generated JSON stored in local filesystem storage.
- Authenticated owner/admin download route for completed export JSON.
- Export UI with concept selection, include toggles, schema preview, previous export records, summaries, and download links.
- Audit events for export completion and download.
- Reviewer access to export UI is blocked.
- Stage QA script now requires the export Playwright suite.

Verification:

- `tests/e2e/export.spec.ts` covers:
  - owner generates a concept export
  - completed export record appears in the UI
  - export summary shows page and comment counts
  - JSON download works through the authenticated download route
  - downloaded JSON contains schema version, Claude instructions, concept title, pages, comments, links, and ingestion reports
  - reviewer role is redirected away from export UI
- Latest full gate:
  - `npm run qa` passed: 38 Playwright tests across desktop and mobile.
  - `npm run build` passed.
  - `npm audit --omit=dev` found 0 vulnerabilities.
  - `npx prisma validate` passed.
  - Docker Postgres was healthy.

## Completed: Stage 7 - Real-Time Collaboration, Notifications, And Versioning

Deliverables:

- Concept version model with current-version tracking.
- Initial uploads create version 1 records and re-uploads create new version records.
- Versioned object-storage prefixes for uploaded and extracted prototype files.
- Version-aware ingestion for pages, files, links, comments, and review routing.
- Concept detail version history with current-version indicator and new-version upload form.
- Review page version switcher, selected-version viewer, and auto-refresh activity polling.
- Authenticated prototype file route supports explicit `versionId` and defaults to current version.
- Feedback inbox with filters for status, page, target type, author, attachment state, and current/drifted version.
- Target drift indicators for feedback attached to older concept versions.
- Mention parsing for `@user@example.com` feedback.
- Durable notification records and notification center in the feedback inbox.
- Mention email notifications sent via SMTP when configured, otherwise logged by the app.
- Playwright worker count capped for stable full-suite QA against the local Docker database.
- Stage QA script now requires the collaboration Playwright suite.

Verification:

- `tests/e2e/collaboration.spec.ts` covers:
  - owner uploads a concept and creates reviewer mention feedback
  - mentioned reviewer sees unread notification in the feedback inbox
  - mention email is logged by the app when SMTP is not configured
  - reviewer can mark notifications as read
  - owner uploads a second concept version
  - latest version becomes current
  - older feedback remains available
  - drifted feedback filter exposes old-version comments
- Latest full gate:
  - `npm run qa` passed: 42 Playwright tests across desktop and mobile.
  - `npm run build` passed.
  - `npm audit --omit=dev` found 0 vulnerabilities.
  - `npx prisma validate` passed.
  - Docker Postgres was healthy.

## Completed: Stage 8 - Admin, Security, Observability, And Operations

Deliverables:

- Workspace settings expanded with storage usage, upload limits, dependency status, and member controls.
- Owner-only member role updates and member removal.
- Last-owner protection for role changes and removals.
- Workspace upload/storage limits persisted in the database.
- ZIP upload and concept-version upload enforce workspace upload limits.
- Searchable audit log UI with action, entity, and actor/event text filters.
- Audit metadata redaction for token, hash, password, and secret fields.
- In-memory rate limiting for registration, login, concept upload, version upload, comments, replies, status changes, share-link creation, share password attempts, guest comments, and export generation.
- User-facing rate-limit errors on auth, upload, review, share, concept detail, and export screens.
- Security headers for page routes through `next.config.mjs`.
- Readiness endpoint at `/api/ready` checking Postgres and local filesystem storage.
- Authenticated metrics endpoint at `/api/metrics` exposing ingestion run status counts.
- Structured JSON logger for readiness and metrics events.
- Operations runbook covering readiness, backup, restore, local filesystem storage, retention, and incident checks.
- Stage QA script now requires the settings and security Playwright suites.

Verification:

- `tests/e2e/settings.spec.ts` covers:
  - owner role update for a reviewer
  - audit-log filtering for role changes
  - dependency status visibility
  - last-owner protection
  - workspace upload limit update
  - configured upload limit enforcement
- `tests/e2e/security.spec.ts` covers:
  - page security headers
  - readiness dependency health
  - authenticated metrics queue counts
  - login rate limiting
  - concept upload rate limiting
  - comment creation rate limiting
  - share password rate limiting
  - export generation rate limiting
- Latest full gate:
  - `npm run qa` passed: 62 Playwright tests across desktop and mobile.
  - `npm run build` passed.
  - `npm audit --omit=dev` found 0 vulnerabilities.
  - `npm run typecheck` passed.
  - `npm run lint` passed.
  - `npx prisma validate` passed.
  - Docker Postgres was healthy.

## Completed: Stage 9 - Production Hardening And Launch

Deliverables:

- Accessibility smoke checks for public, auth, and authenticated core pages.
- Keyboard focus smoke coverage for public/auth entry points.
- Core page timing budgets for concept library, upload, feedback, exports, and settings.
- Launch smoke coverage for repeated readiness and metrics requests.
- Large navigation ZIP upload resilience coverage.
- Release verification script for production docs, CI, Docker QA, migration baseline, and launch Playwright coverage.
- GitHub Actions CI workflow for install, Prisma validation, release verification, typecheck, lint, Playwright, build, and audit.
- Deployment guide covering release gates, environment promotion, migrations, image build, rollback, and launch smoke.
- Prisma baseline migration materialized in `prisma/migrations/20260706120000_baseline`.
- Docker QA now runs against a production standalone Next.js app container.
- Docker QA setup handles clean databases, baselines existing local QA schemas, and then runs `prisma migrate deploy`.
- Production cookies now use the configured `APP_URL` scheme for secure-cookie behavior, allowing HTTP-only Docker QA and HTTPS production deployments.

Verification:

- `tests/e2e/launch.spec.ts` covers:
  - accessibility and keyboard smoke for public/auth pages
  - accessibility smoke and timing budgets for authenticated core pages
  - repeated readiness and metrics launch smoke requests
  - large ZIP intake without destabilizing upload flow
- Final release gates:
  - `npm run qa` passed: 70 Playwright tests across desktop and mobile.
  - `npm run build` passed.
  - `npm audit --omit=dev` found 0 vulnerabilities.
  - `npm run qa:release` passed.
  - `npm run qa:stage` passed.
  - `npx prisma validate` passed.
  - `npx prisma migrate deploy` applied the baseline migration cleanly against an empty verification database.
  - `npm run docker:qa` passed: 70 Playwright tests across desktop and mobile against the production `app-qa` container.
  - Docker Postgres and the production app QA container were healthy.

## Current QA Note: Gym Prototype Rendering Regression

Date: 2026-07-06

Fixes:

- Prototype CSP now allows the external React UMD and Google Fonts resources used by Decohere `.dc.html` exports while keeping previews sandboxed.
- Prototype HTML responses sanitize risky templated SVG attributes and the support runtime maps those attributes back to safe SVG props at render time.
- Codex SDK ingestion now falls back to deterministic navigation planning for recoverable runtime failures such as usage limits, timeouts, invalid JSON, or invalid entry-file selections. Strict Codex setup/auth failures still fail when `CODEX_AUTH_REQUIRED=true`.
- Manual ingestion reruns redirect back to the ingestion page with a visible failure banner instead of surfacing a Next.js server error page.
- Large prototype ingestion now performs object-storage writes before the Prisma transaction and keeps only database mutations inside the transaction, preventing transaction expiry while processing archives like `gym_prototype.zip`.
- Review pin placement now uses an explicit overlay above the iframe and disables iframe pointer capture while placing pins, making desktop and mobile comment placement reliable.
- Docker QA now uses a dedicated `concept-review-web-qa` network alias so the QA runner cannot accidentally hit the normal development app container when both compose profiles exist.
- Production and QA Dockerfiles now configure npm fetch retry/timeouts and retry Prisma generation with checksum-fetch tolerance for transient Prisma binary checksum availability.

Verification:

- `npm run test:unit` passed: 10 unit tests.
- `npm run typecheck` passed.
- `npm run lint` passed.
- `npm run qa:stage && npm run qa:release` passed.
- `npm run build` passed.
- `npx playwright test tests/e2e/review.spec.ts tests/e2e/collaboration.spec.ts tests/e2e/export.spec.ts --project=chromium-desktop --project=mobile-chrome` passed: 12 focused review/collaboration/export tests.
- `PLAYWRIGHT_BASE_URL=http://localhost:3000 PLAYWRIGHT_SKIP_WEBSERVER=true npx playwright test tests/e2e/gym-prototype.spec.ts --project=chromium-desktop` passed against the local Docker app using the real `/Users/cmmrox/Personal/Projects/Concepts/gym_prototype.zip`.
- `npm run docker:qa` passed after QA alias isolation: 70 passed, 2 skipped. The skipped cases are the desktop-only `gym-prototype.spec.ts` in the mobile project and the Docker-container run where the host ZIP is intentionally unavailable.
- After QA, all concept records, concept-linked export records, concept-linked notifications, and stored objects were cleared from the local app workspace.

## Enhancement: Customer-Facing AI Ingestion (Names, Summaries, Thumbnails, Themed Index)

Date: 2026-07-08

Goal: make an uploaded concept shareable with non-technical customers for feedback. The AI now names each screen in plain product language (never a raw filename or `.html`), writes a one-sentence per-page summary, and — when the upload has no usable index — produces a branded, themed landing page with per-page thumbnails so customers can navigate and understand the concept.

Data model (`prisma/migrations/20260708130805_ai_page_display_names`, additive/nullable, backward compatible):

- `ConceptPage.displayName`, `ConceptPage.summary`, `ConceptPage.sortOrder`.
- `Concept.aiSummary`, `Concept.indexTheme`; mirrored on `ConceptVersion`.

Deliverables:

- Scanner extracts per-page headings, meta description, and a capped body excerpt to give the AI real content signal (`src/features/ingestion/scanner.ts`).
- AI navigation contract extended for customer-facing output: `displayName`, `summary`, optional `group`, concept summary, and a validated theme accent color. The strict output JSON schema lists every property in `required` (nullability via type union) per the Codex model's strict-schema rules (`src/server/llm/schemas/ingestion-plan.ts`, `prompts/ingestion-navigation.ts` → prompt version `ingestion-navigation-v2`).
- Deterministic fallback and every UI surface resolve a customer-safe name via `resolvePageDisplayName` (displayName → usable `<title>` → filename-derived), so a technical filename never reaches a customer (`src/lib/friendly-page-name.ts`).
- Per-page SVG "cover card" thumbnails generated without a headless browser, themed by the AI accent color, XML-escaped, stored as ConceptFiles under the reserved `__thumbnails__/` prefix (`src/server/thumbnails/page-thumbnail.ts`, `src/features/ingestion/thumbnail-paths.ts`).
- Themed review index rendered from a trusted app template (not AI-authored HTML) using AI-provided names/summaries/theme, with all page-derived content HTML-escaped (`src/features/ingestion/review-index-template.ts`).
- Friendly names/summaries/thumbnail keys surfaced across share viewer, review, concept detail, ingestion review, feedback inbox, and the JSON export.

Verification:

- `npm run typecheck`, `npm run lint`, and `npm run test:unit` (33 unit tests, including friendly-name resolution, thumbnail SVG escaping/determinism, index-template escaping/grouping, and plan-schema validation) passed.
- Targeted Playwright suites re-run in isolation passed (auth, ingestion, share, export, collaboration, gym-prototype). Two unrelated pre-existing failures remain: `upload.spec.ts`/`launch.spec.ts` assert a transient "Processing" state that never renders because ingestion runs synchronously in the upload action.
- Manually verified end-to-end against the local Docker app with the real Codex SDK for both the generated-index path (no index in ZIP) and the pass-through path (ZIP already has a good index); confirmed no `.html`/technical names reach customer-facing surfaces.
