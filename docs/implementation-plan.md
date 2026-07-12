# Concept Review Hub Production Implementation Plan

This plan is based on the business solution document and the generated UI mockups in:

- `/Users/cmmrox/Personal/Projects/Concepts/business-solution-prototype-concept-review-platform.md`
- `/Users/cmmrox/Personal/Projects/Concepts/concept-review-hub-ui-mockups`

The goal is a production application, not an MVP prototype. Each stage must finish with a runnable application, automated QA, Playwright tests, and a release-quality deliverable.

## Delivery Rules For Every Task

Each implementation task follows the same loop:

1. Implement the task in the smallest production-safe slice.
2. Run the app locally or through Docker when service dependencies are required.
3. Run task-specific unit/integration checks.
4. Run or add Playwright coverage for the user-facing path.
5. Fix issues and repeat until checks pass.
6. Update docs, env notes, and QA notes when behavior changes.

No stage is considered complete until:

- `npm run qa:stage` passes.
- `npm run typecheck` passes.
- `npm run lint` passes.
- `npm run test:e2e` passes.
- Docker services needed by the stage run cleanly.
- The completed screens match the relevant UI mockups closely enough for implementation use.

## Stage 0: Foundation, Structure, And QA Harness

Production release deliverable: a dockerized project skeleton with route boundaries, domain schema, QA automation scaffolding, and release plan.

| Task | Deliverable | QA test cases | Playwright coverage |
|---|---|---|---|
| 0.1 Project scaffold | Next.js TypeScript app folder with App Router, Tailwind, feature folders, route placeholders, and shared UI primitives. | Required files exist; route folders match mockup inventory; app shell renders without missing imports. | `stage-00-foundation.spec.ts` visits `/`, `/concepts`, `/login`, `/share/demo-token`. |
| 0.2 Docker services | Per-service compose files: `docker-compose.postgres.yml` (local DB), `docker-compose.local.yml` (app dev), `docker-compose.prod.yml` (app-only, external DB, opt-in migrate), and `docker-compose.qa-automation.yml` (self-contained QA). | Compose config validates; healthchecks defined; local service ports documented. | Later Docker QA runs E2E via `docker-compose.qa-automation.yml`. |
| 0.3 Data model | Prisma schema for users, workspaces, concepts, files, pages, links, comments, attachments, share links, AI runs, exports, audit events. | `prisma validate`; relation indexes support planned queries; destructive deletes scoped by workspace/concept. | Not directly UI; covered by API/integration tests when DB stage begins. |
| 0.4 QA harness | Playwright config, smoke specs, and `scripts/qa-stage.mjs`. | QA script checks required directories, config files, docs, schema, and mockup references. | Smoke spec verifies foundation pages and responsive basics. |
| 0.5 Planning docs | Stage plan, project structure, QA automation plan, and release checklist. | Docs include deliverable, QA, and E2E expectations per stage. | Not applicable. |

## Stage 1: Authentication, Workspace, And RBAC

Production release deliverable: secure account registration/login, session handling, workspace creation, roles, and protected routes.

| Task | Deliverable | QA test cases | Playwright coverage |
|---|---|---|---|
| 1.1 Auth persistence | Registration, login, logout, password hashing, session cookie, and user table writes. | Reject duplicate email; reject weak password; hash never returned; session expires correctly. | `auth.spec.ts` registers user, logs out, logs in, sees dashboard. |
| 1.2 Workspace bootstrap | First user creates workspace and becomes owner. | Workspace slug uniqueness; owner membership exists; user cannot create orphan concepts. | Register flow lands on `/concepts` with workspace name. |
| 1.3 Route protection | Middleware/server guards for app routes and API routes. | Anonymous user redirects to login; authenticated user cannot access another workspace. | Anonymous `/concepts` redirects; authenticated `/concepts` loads. |
| 1.4 Role permissions | Owner/Admin/Reviewer permissions for upload, comment, share, export, settings. | Reviewer blocked from settings/share export where disallowed; owner can invite. | Role fixture users verify nav/actions visible or hidden. |
| 1.5 Invite and member management base | Invite member form, role changes, member list, and audit events. | Cannot demote last owner; invalid email rejected; audit event created. | Settings page invite and role-change flow. |

## Stage 2: Concept Library, ZIP Upload, And Storage Intake

Production release deliverable: authenticated users can upload static prototype ZIPs into local app storage and track ingestion state.

| Task | Deliverable | QA test cases | Playwright coverage |
|---|---|---|---|
| 2.1 Concept dashboard data | Searchable/filterable concept library backed by Postgres. | Search by title; filter by status; empty state; pagination threshold. | `concept-library.spec.ts` filters Ready/Processing/Needs review. |
| 2.2 Upload form and API | ZIP upload UI and API route with size/type validation. | Reject non-ZIP; reject oversized file; accept valid ZIP; show upload progress. | `upload.spec.ts` uploads sample ZIP and sees Processing state. |
| 2.3 Local storage adapter | Filesystem upload helpers for original ZIP and extracted assets. | Storage root exists; object key includes workspace/concept scope; authenticated routes can read stored files. | API integration, not direct UI. |
| 2.4 In-app ingestion | App process starts ingestion after upload; concept status updates to Processing/Ready/Failed. | One ingestion run per upload; failed run writes status. | Upload flow reaches completed or failed ingestion state. |
| 2.5 Upload audit | Audit event for upload start/failure/success. | Audit metadata includes concept id, user id, size, filename. | Settings/audit UI covered in later stage. |
| 2.6 Concept deletion | Owner/admin exact-title deletion with complete relational and filesystem cleanup. See `docs/concept-deletion.md`. | Workspace isolation; confirmation validation; cascade and non-cascade rows; concept and export objects; append-only audit history retained plus a `concept.deleted` event. | `concept-deletion.spec.ts` deletes a fully populated concept and verifies every owned artifact is gone. |

## Stage 3: Deterministic Ingestion, AI Navigation, And Review Index

Production release deliverable: uploaded concepts are safely extracted, scanned, thumbnailed, and reviewed with AI-assisted navigation plans when needed. The AI plan produces customer-facing screen names (never raw filenames), per-page summaries, and a themed index so a concept can be shared with non-technical stakeholders for feedback.

| Task | Deliverable | QA test cases | Playwright coverage |
|---|---|---|---|
| 3.1 Safe unzip processor | ZIP Slip-safe extraction, file count limits, extension allow/block policy, extracted size limits. | Reject path traversal; reject blocked extension; stop at file count; preserve safe nested folders. | Upload malicious fixture and verify failed ingestion message. |
| 3.2 HTML scanner | Parse HTML files, titles, anchors, internal link graph, entry-page candidate. | Detect `index.html`; identify orphan pages; mark broken internal links; ignore external links. | Ingestion review page shows pages and warnings. |
| 3.3 Thumbnail generation | App-side SVG "cover card" thumbnail per page (no headless browser), themed by the AI accent color and stored locally as a ConceptFile. | Thumbnail SVG stored and served; XML-safe escaping of page name/summary; deterministic output; invalid accent color falls back to palette. | Generated review index renders a thumbnail per page card. |
| 3.4 AI structured plan | Codex SDK integration returning validated JSON for a customer-facing navigation plan (friendly page names, per-page summaries, optional grouping, concept summary, theme accent) using local Codex auth. | No arbitrary code execution; strict JSON schema validation (all properties required, nullable via type union); deterministic fallback for tests/recovery; prompt excludes raw file buffers and secrets; page content (headings/meta/excerpt) capped before sending. | Mocked AI plan appears on ingestion review screen with provider/fallback status, friendly names, and summaries. |
| 3.5 `review-index.html` generation | Server-rendered, themed customer-facing index built from the AI plan (trusted app template, not AI-authored HTML): hero with concept summary, grouped page cards with thumbnail, friendly name, and summary. | Generated links resolve; all page-derived content HTML-escaped; accent color validated; manual approval supported. | Approve index and open review at generated entry page. |
| 3.6 Ingestion review UI | File tree, detected pages, warnings, AI plan, approve/edit/rescan actions. | Approve changes status Ready; edit plan persists; rescan starts new run. | `ingestion-review.spec.ts` approves a needs-review concept. |

## Stage 4: Prototype Viewer, Annotation, Comments, And Attachments

Production release deliverable: reviewers can open prototype pages, navigate safely, add page/area/element comments, upload images, reply, and resolve feedback.

| Task | Deliverable | QA test cases | Playwright coverage |
|---|---|---|---|
| 4.1 Sandboxed preview route | Static prototype assets served through controlled route or isolated storage path. | CSP and sandbox set; blocked server-side scripts; assets resolve; absolute path handling logged. | Viewer opens concept entry page in iframe. |
| 4.2 Viewer toolbar | Page selector, viewport selector, annotation toggle, share/export shortcuts. | Viewport changes canvas size; page selector updates path; annotation off allows normal clicking. | `viewer.spec.ts` switches viewport and pages. |
| 4.3 Area comments | Click/drag target area, store coordinates, viewport, scroll, screenshot context. | Coordinates stable after scroll; required body validation; page path captured. | Add area comment and see pin/sidebar thread. |
| 4.4 Page comments | Add whole-page feedback without pin. | Comment attaches to page; visible in page filter; status open by default. | Add page comment from toolbar. |
| 4.5 Element comments | Selector capture with fallback coordinates and text snippet. | Selector generated for stable element; fallback when cross-origin/sandbox prevents selector. | Add element comment on test fixture button. |
| 4.6 Image attachments | Upload attachment images to local storage, generate thumbnails, attach to comment. | Reject invalid MIME; enforce size; thumbnail dimensions saved. | Add comment with image attachment and view thumbnail. |
| 4.7 Replies and statuses | Threaded replies and status workflow Open/In progress/Resolved/Rejected. | Only authorized roles resolve; status history audited. | Reply to a comment and mark resolved. |

## Stage 5: Share Links And Guest Review

Production release deliverable: admins can create restricted per-concept links and guests can view or comment based on permission without workspace access.

| Task | Deliverable | QA test cases | Playwright coverage |
|---|---|---|---|
| 5.1 Share link settings | Create, copy, regenerate, revoke, expiry, password, hide internal comments. | Token hash only stored; expired/revoked links denied; password gate enforced. | `share-settings.spec.ts` creates and revokes link. |
| 5.2 Guest viewer | Responsive guest route for one concept with Fit, 10%-200% zoom, 100% reset, fullscreen, and mobile pinch zoom. | Guest cannot access dashboard/API workspace; page navigation stays scoped to concept; Fit recalculates for viewport changes; controls remain usable at desktop and mobile widths. | Guest opens `/share/:token`, fits and zooms a tall prototype, pinches on mobile, navigates pages in fullscreen, and sees comments. |
| 5.3 Guest comments optional | Guest name prompt and comment permission mode. | View-only hides composer; comment mode requires name; internal comments hidden. | Guest adds comment only when link permits. |
| 5.4 Access logs | Track guest access, created links, revocations, failed password attempts. | Log does not store raw token; rate limit repeated failures. | Share settings access log updates. |

## Stage 6: Claude-Ready JSON Export

Production release deliverable: admins can generate stable versioned JSON exports with pages, comments, attachments, screenshots, AI warnings, and instructions.

| Task | Deliverable | QA test cases | Playwright coverage |
|---|---|---|---|
| 6.1 Export schema | Versioned export builder for one concept or workspace. | Schema matches contract; comments include targets; attachments include signed/public URLs. | Unit snapshot plus export preview UI. |
| 6.2 Export generation | App process creates export record and stores JSON locally. | Failure state visible; retry supported through regeneration. | Generate export and wait for Completed. |
| 6.3 Export UI | Scope, include toggles, URL duration, preview, previous export records. | Toggles affect preview; download link works; access restricted by role. | `export.spec.ts` generates and downloads JSON. |
| 6.4 Export security | URL mode policy, signed URL duration, audit event. | Expired signed URLs denied; export logs created; no hidden internal comments for guest mode. | API tests and UI visible status. |

## Stage 7: Real-Time Collaboration, Notifications, And Versioning

Production release deliverable: production collaboration features for active review sessions and evolving concept versions.

| Task | Deliverable | QA test cases | Playwright coverage |
|---|---|---|---|
| 7.1 Realtime comments | WebSocket or realtime provider for comment create/update/status changes. | Two browsers sync without refresh; reconnect backfills missed comments. | Multi-page Playwright test with two browser contexts. |
| 7.2 Mentions and notifications | Mention parsing, notification records, optional SMTP email or console logging. | Mentioned user notified once; permission prevents mentioning outsiders. | Add mention and verify notification UI. |
| 7.3 Concept versions | Re-upload concept as new version with previous feedback preserved. | Version history; default latest; old version still reviewable. | Upload v2 and switch between versions. |
| 7.4 Target drift handling | Preserve selector + coordinates + screenshot context across versions. | Missing selector flagged; unresolved comments remain findable. | Open old comment on new version and see drift warning. |
| 7.5 Advanced filters | Filter comments by status, page, target, user, attachment, version. | Combined filters correct; saved filter state optional. | Feedback inbox filter matrix. |
| 7.6 Page review management | Per-version page ordering and reversible review visibility, consistently enforced for internal review, guest shares, generated indexes, and exports. See `docs/page-review-management.md` and `impl-plans/page-review-management/`. | Atomic reorder/visibility updates; permission and version isolation; disabled HTML denial; historical feedback preservation. | `page-management.spec.ts` plus review/share/security/export regression. |

## Stage 8: Admin, Security, Observability, And Operations

Production release deliverable: operational controls needed for safe production use.

| Task | Deliverable | QA test cases | Playwright coverage |
|---|---|---|---|
| 8.1 Workspace settings | Members, roles, storage usage, ZIP limits, local storage status. | Cannot break last owner; limits apply to upload API; settings audited. | Settings role and limit updates. |
| 8.2 Audit log UI | Searchable audit log covering every user action (auth, uploads, deletes, exports, share links, role changes, comments, page management). See `docs/audit-logging.md`. | Audit entries immutable; filters work; keyset pagination for large logs; sensitive data redacted. | Audit log filter by action/entity and cursor pagination. |
| 8.3 Rate limiting | Auth, upload, comments, share password, export endpoints rate-limited. | Exceed limits returns safe error; privileged users not globally exempt. | API tests plus UI error checks. |
| 8.4 Security hardening | CSP, iframe sandbox, token hashing, signed URLs, sanitize rendered comments. | XSS fixtures blocked; guest link scope enforced; unsafe uploads rejected. | Security fixture Playwright checks script non-execution. |
| 8.5 Observability | Structured logs, database-backed metrics, error reporting hooks, health/readiness endpoints. | Health endpoints fail when dependencies unavailable; logs include trace ids. | Health endpoint checks in Docker QA. |
| 8.6 Backup and retention policy | Database backup docs, local storage backup docs, retention settings. | Restore drill documented; old exports lifecycle tested in staging. | Not UI; operational checklist. |

## Stage 9: Production Hardening And Launch

Production release deliverable: release candidate ready for production deployment.

| Task | Deliverable | QA test cases | Playwright coverage |
|---|---|---|---|
| 9.1 Accessibility pass | Keyboard navigation, focus states, contrast, labels, reduced motion. | Axe scan passes critical rules; all core flows keyboard reachable. | Playwright accessibility smoke on core pages. |
| 9.2 Performance pass | Dashboard, viewer, upload, export meet production budgets. | Dashboard loads under budget; large concept uses pagination/lazy loading. | Lighthouse or Playwright timing assertions for key pages. |
| 9.3 Load and resilience | Large ZIP stress, DB indexes, and in-app processing recovery. | Upload/ingestion stress fixtures; no app crash under failed AI. | Selected stress smoke in CI profile. |
| 9.4 CI/CD | Docker build, migrations, tests, image publishing, environment promotion. | CI blocks on failing lint/type/e2e; migration deploy tested. | E2E runs against preview deployment. |
| 9.5 Final release verification | End-to-end production checklist signed off. | Full regression run; security checklist; backup/restore check; smoke on deployment. | Full Playwright suite with screenshots/videos on failure. |

## Execution Order For Future Prompts

Use this order after Stage 0:

1. Install dependencies and verify the skeleton boots locally.
2. Complete Stage 1 auth and workspace.
3. Complete Stage 2 concept upload intake.
4. Complete Stage 3 ingestion and AI-assisted index review.
5. Complete Stage 4 review/comment workflows.
6. Complete Stage 5 sharing.
7. Complete Stage 6 export.
8. Complete Stage 7 advanced collaboration.
9. Complete Stage 8 operations/security.
10. Complete Stage 9 release candidate.

Each future prompt should name the next stage or task. If no task is named, continue with the first incomplete task in this document.
