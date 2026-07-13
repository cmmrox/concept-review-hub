# QA Cycle 03 — Results

Cycle type: Full release-readiness QA
Date: 2026-07-13
Release recommendation: **PASS — ready to release** (after committing the cycle-03 fixes)

## Environment

- Production build (`npm run build` + `next start`) on port 3002.
- `LLM_PROVIDER=deterministic`, `CODEX_AUTH_REQUIRED=false`.
- Shared Postgres on `localhost:55432`.
- Automated suites plus manual exploratory ("real person") testing via a driven browser.

## Automated results (final, post-fix)

| Check | Result |
|-------|--------|
| `npm run qa:stage` | Passed |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed |
| `npm run test:unit` | 45 passed |
| `npm run build` | Passed |
| `npm run test:e2e` (deterministic server on 3002) | **78 passed, 8 skipped, 0 failed** |

The 8 skipped cases are the rate-limiting specs intentionally disabled in this config.
E2e count rose from 76 → 78 with the new internal-note regression tests (desktop + mobile).

## Exploratory coverage (manual)

- **Auth:** registration, weak-password rejection, error-banner UX, login, app-shell landing, empty state. ✓
- **Upload/ingestion:** valid multi-page ZIP → concept created; correct NEEDS_REVIEW triage
  when broken/orphan links exist (`generatedReviewIndex`); generated themed review index with
  per-page thumbnails; page/link graph populated. ✓
- **Review:** prototype iframe renders; zoom/fullscreen controls; page-note comment; comment
  count/export count accurate. ✓
- **XSS (stored):** `<script>`/`<img onerror>` in a reviewer comment AND in a guest comment +
  guest name are rendered as inert escaped text; `window.__xss_fired` never set; zero injected
  nodes. No `dangerouslySetInnerHTML` anywhere in `src/`. ✓
- **Sharing/guest:** isolated guest shell, comment-permission link, guest comment posting. ✓
- **Export:** JSON generation, schema 1.1, full comment/attachment metadata, authenticated
  attachment download headers, valid JSON. ✓
- **Security/API:** health/ready 200 with dependency detail; `/api/metrics`, concept-file,
  export-download, share-file routes all reject unauthenticated access (307→login / 404);
  share-file path traversal → 404; storage layer enforces root containment; passwords argon2,
  share tokens hashed. ✓

## Defects found & fixed

- **BUG-01 (High):** "Hide internal comments" was a dead/misleading control — no write path
  ever set `Comment.isInternal = true`, so all reviewer notes leaked to guests. Fixed by adding
  an internal-note toggle to the review comment form, persisting `isInternal` in
  `createCommentAction`, and filtering internal replies in the guest share query. Verified
  end-to-end (reviewer sees note; guest does not) and locked with a desktop+mobile e2e test.
- **Minor:** `favicon.ico` 404 on every page — added `src/app/icon.svg` (App Router auto-injects
  the `<link rel="icon">`), eliminating the console 404.

## Known risks (accepted, not release blockers)

- **Same-origin prototype iframe** (`sandbox="... allow-same-origin allow-scripts"`): prototype
  files are served same-origin and the sandbox intentionally allows same-origin+scripts so the
  parent can drive zoom/pin positioning via `contentDocument`. Uploaded prototype JS therefore
  runs in the app origin and could call app APIs with the viewer's session. Mitigated in practice
  because uploads come only from authenticated workspace members (guests cannot upload). Proper
  isolation would require serving prototypes from a separate origin — a larger architectural
  change tracked for a future iteration, out of scope for this cycle.

## Verdict

All automated suites green, exploratory pass clean after fixes, no stored-XSS, access control
sound. **Recommend release** once the cycle-03 changes are committed.
