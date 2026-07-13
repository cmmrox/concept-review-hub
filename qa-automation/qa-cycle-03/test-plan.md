# QA Cycle 03 — Full-Application Test Plan

Cycle type: Full release-readiness QA
Date: 2026-07-13
Tester: automated + exploratory ("real person") pass
Environment under test: production build (`next build` + `next start`) on port 3002,
`LLM_PROVIDER=deterministic`, `CODEX_AUTH_REQUIRED=false`, shared Postgres on 55432.

This plan enumerates test cases for every feature, grouped by module. Each case has an
ID, preconditions, steps, and expected result. Execution status and evidence are tracked
in `results.md`; defects in `bugs/`.

---

## 1. Authentication & Session (AUTH)

| ID | Title | Steps | Expected |
|----|-------|-------|----------|
| AUTH-01 | Register new owner + workspace | Fill register form with valid name/email/password(≥10)/workspace | Account + workspace created, OWNER membership, redirect to /concepts |
| AUTH-02 | Register weak password | password < 10 chars | Rejected with validation error, no account |
| AUTH-03 | Register short name / workspace | name or workspace < 2 chars | Rejected with validation error |
| AUTH-04 | Register invalid email | malformed email | Rejected with validation error |
| AUTH-05 | Register duplicate email | email already used | "account already exists" error, no second account |
| AUTH-06 | Register rate limit | 4th attempt within 60s for same email | Throttled message |
| AUTH-07 | Login valid | correct credentials | Session set, redirect to /concepts |
| AUTH-08 | Login wrong password | valid email, bad password | "Email or password is incorrect", login_failed audit |
| AUTH-09 | Login unknown email | nonexistent email | "Email or password is incorrect" (no user enumeration) |
| AUTH-10 | Login rate limit | 6th attempt within 60s | Throttled message |
| AUTH-11 | Logout | click logout | Session cleared, redirect to /login, logged_out audit |
| AUTH-12 | Protected route anonymous | GET /concepts without session | Redirect to /login |
| AUTH-13 | Session cookie flags | inspect cookie | httpOnly; secure only when APP_URL https |
| AUTH-14 | Email normalization | register with MixedCase@X, login lowercase | Same account |

## 2. Workspace, Roles & Members (WS)

| ID | Title | Steps | Expected |
|----|-------|-------|----------|
| WS-01 | Create invitation (owner/admin) | settings → invite email+role | Pending invitation created, audit event |
| WS-02 | Invitation invalid email | bad email | Rejected |
| WS-03 | Reviewer cannot invite | reviewer opens settings invite | Forbidden / redirect |
| WS-04 | Update member role | owner changes member role | Role updated, audit event |
| WS-05 | Last-owner protection | owner demotes/removes only owner | Blocked |
| WS-06 | Upload limit enforcement | set low upload limit, upload larger ZIP | Rejected with limit message |
| WS-07 | Audit log pagination | many events | Stable cursor, no dup/skip across pages |
| WS-08 | Audit filter | filter by action/entity | Correct subset |
| WS-09 | Reviewer blocked from owner/admin routes | reviewer visits settings | Redirect/forbidden |

## 3. Concept Upload & Ingestion (UP / ING)

| ID | Title | Steps | Expected |
|----|-------|-------|----------|
| UP-01 | Valid ZIP upload | upload well-formed prototype ZIP | Concept created, becomes READY, redirect to concept |
| UP-02 | Non-ZIP rejected | upload .txt/.png | Rejected with clear error |
| UP-03 | Oversized ZIP | ZIP > MAX_ZIP_BYTES or workspace limit | Rejected |
| UP-04 | ZIP too many files | > MAX_EXTRACTED_FILES | Rejected |
| UP-05 | ZIP extracted-bytes cap | decompressed > MAX_EXTRACTED_BYTES (zip bomb) | Rejected |
| UP-06 | Path traversal entry in ZIP | member name `../evil` | Rejected/sanitized, nothing escapes storage root |
| UP-07 | Blocked file types in ZIP | .exe/.php etc. | Skipped/blocked per policy |
| UP-08 | Empty ZIP / no HTML | ZIP with no html | Handled (NEEDS_REVIEW or generated index), no crash |
| ING-01 | Entry page auto-detected | ZIP with index.html | entryPage set, pages listed |
| ING-02 | No entry → generated index | multi-page, no index | Deterministic themed review index generated |
| ING-03 | Thumbnails generated | after ingestion | Per-page SVG thumbnails exist |
| ING-04 | Links scanned | prototype with internal + broken links | Links recorded, broken flagged |
| ING-05 | Codex failure fallback | provider error (capacity/overloaded/timeout) | Falls back to deterministic, ingestion completes |
| ING-06 | Ingestion status page | open ingestion page | Shows run status/provider/warnings |

## 4. Concept Library & Detail (LIB)

| ID | Title | Steps | Expected |
|----|-------|-------|----------|
| LIB-01 | Library lists concepts | /concepts | Shows workspace concepts with status/counts |
| LIB-02 | Empty state | new workspace | Friendly empty state + upload CTA |
| LIB-03 | Concept detail | open a concept | Shows metadata, pages, versions, shares |
| LIB-04 | Cross-workspace isolation | user A opens user B's concept id | 404/redirect, no leakage |
| LIB-05 | Mobile library no overflow | narrow viewport | No horizontal scroll |

## 5. Visual Review & Commenting (REV)

| ID | Title | Steps | Expected |
|----|-------|-------|----------|
| REV-01 | Page-level comment | add comment targetType PAGE | Comment saved, count incremented |
| REV-02 | Area/element pin | pin at x,y with viewport | Coordinates stored, pin rendered |
| REV-03 | Comment min/max length | body < 3 or > 4000 | Rejected |
| REV-04 | Attachment valid image | attach png/jpg/webp/gif | Stored, referenced |
| REV-05 | Attachment too large | > 8MB | Rejected |
| REV-06 | Attachment bad type | .svg/.exe | Rejected |
| REV-07 | Reply to comment | add reply | Reply saved, thread updated |
| REV-08 | Status change (owner/admin) | open→in progress→resolved→rejected | Updated, audit event |
| REV-09 | Reviewer cannot change status | reviewer attempts status change | Forbidden |
| REV-10 | Comment on disabled page | pageId with isReviewEnabled=false | Rejected page-not-found |
| REV-11 | XSS in comment body | body with `<script>`/`<img onerror>` | Rendered as text, not executed |
| REV-12 | Comment rate limit | > 60 comments/min | Throttled |
| REV-13 | Zoom & fullscreen controls | use canvas zoom/fullscreen | Works, no console errors |
| REV-14 | Cross-concept comment | commentId from another concept | Rejected |

## 6. Page Management (PAGE)

| ID | Title | Steps | Expected |
|----|-------|-------|----------|
| PAGE-01 | Toggle review-enabled | disable a page | Page hidden from review + share |
| PAGE-02 | Rename display name | set displayName | Reflected in nav |
| PAGE-03 | Reorder pages | change sortOrder | Order persists |
| PAGE-04 | Delete page | delete a page | Removed, revision bumped, audit event |
| PAGE-05 | Reviewer cannot manage pages | reviewer attempts | Forbidden |
| PAGE-06 | Generated index page immutable/managed | attempt to disable/delete generated index | Handled gracefully |

## 7. Restricted Share Links (SHARE)

| ID | Title | Steps | Expected |
|----|-------|-------|----------|
| SHARE-01 | Create view-only link | owner/admin create | Token returned, guest can view not comment |
| SHARE-02 | Create comment link | permission COMMENT | Guest can comment |
| SHARE-03 | Password-protected link | set password | Guest prompted; correct unlocks, wrong rejected |
| SHARE-04 | Expiry | set expiresInDays, simulate expiry | Expired link denied |
| SHARE-05 | Revoke link | revoke | Link denied afterward |
| SHARE-06 | Hide internal comments | hideInternalComments=true | Internal comments hidden from guest |
| SHARE-07 | Guest comment scoping | guest posts on enabled page | Stored, attributed to guest name |
| SHARE-08 | Guest comment on view-only | guest posts on view-only link | Rejected view-only |
| SHARE-09 | Password rate limit | > 5 wrong passwords/min | Throttled |
| SHARE-10 | Guest file access requires unlock | fetch file on locked link without cookie | 403 |
| SHARE-11 | Share link only serves its version | request other version file | 404 |
| SHARE-12 | Token invalid/garbage | random token | Not found |
| SHARE-13 | Guest shell isolation | share page has no workspace chrome | Isolated layout |
| SHARE-14 | Guest name/body validation | name<2 or body<3 | Rejected |

## 8. Structured JSON Export (EXP)

| ID | Title | Steps | Expected |
|----|-------|-------|----------|
| EXP-01 | Generate export | trigger export for concept | Record COMPLETED, JSON produced |
| EXP-02 | Export content | download JSON | Versioned schema, includes comments + attachment refs |
| EXP-03 | Export download auth | anonymous / cross-workspace download | Denied |
| EXP-04 | Export rate limit | many exports/window | Throttled |
| EXP-05 | Exports listing | /exports | Lists workspace exports with status |
| EXP-06 | Export missing file | record with absent file | Graceful 404 |

## 9. Concept Versions (VER)

| ID | Title | Steps | Expected |
|----|-------|-------|----------|
| VER-01 | Upload new version | upload v2 ZIP | New version, isCurrent moves to v2 |
| VER-02 | Prior review history preserved | v1 comments remain | v1 comments intact, tied to v1 |
| VER-03 | Share targets current version | new share | Uses current version |
| VER-04 | Version-scoped files | request v1 file | Served from v1 |

## 10. Notifications (NOTIF)

| ID | Title | Steps | Expected |
|----|-------|-------|----------|
| NOTIF-01 | Mention creates notification | comment mentions @member | Notification in feedback inbox |
| NOTIF-02 | Self-mention no notify | mention self | No self-notification |
| NOTIF-03 | Mark read | open notification | readAt set |
| NOTIF-04 | Feedback inbox lists items | /feedback | Correct notifications for user |

## 11. Concept Deletion (DEL)

| ID | Title | Steps | Expected |
|----|-------|-------|----------|
| DEL-01 | Owner/admin delete with exact title | type exact title, confirm | Concept + relations + files removed |
| DEL-02 | Wrong confirmation | mismatched title (force submit) | Server rejects, nothing deleted |
| DEL-03 | Reviewer cannot delete | reviewer | Control absent / forbidden |
| DEL-04 | Cleanup completeness | after delete | versions/pages/files/comments/replies/attachments/shares/exports/notifications/audit(except deletion event) removed; storage prefix removed |

## 12. Security & Infra (SEC)

| ID | Title | Steps | Expected |
|----|-------|-------|----------|
| SEC-01 | Prototype CSP + sandbox | inspect served prototype headers | CSP restricts, nosniff present |
| SEC-02 | Prototype response transform | linked assets rewritten | Rewritten to app routes, no external leakage |
| SEC-03 | Path traversal on file route | `..%2f..%2fetc/passwd` | 404, no escape |
| SEC-04 | Passwords hashed (argon2) | inspect DB | No plaintext |
| SEC-05 | Share tokens hashed | inspect DB | Only tokenHash stored |
| SEC-06 | Health/readiness | /api/health, /api/ready | 200 with status |
| SEC-07 | Metrics endpoint | /api/metrics | Serves metrics (access control as designed) |
| SEC-08 | Unauthorized API access | file/export APIs without session | 401/404 |

## 13. Responsive / UX (UX)

| ID | Title | Steps | Expected |
|----|-------|-------|----------|
| UX-01 | Mobile review canvas | Pixel-5 viewport | Usable, no overflow |
| UX-02 | Mobile library | narrow | No horizontal overflow |
| UX-03 | Error query params surfaced | ?error=... | Shown as user-facing message, not raw |
| UX-04 | Console clean | key pages | No uncaught JS errors |

---

## Execution matrix

Automated coverage maps to: AUTH-01..12, WS-01..09, UP-01/02, ING-*, REV-*, PAGE-*,
SHARE-01..09, EXP-*, VER-*, NOTIF-01, DEL-01..04, SEC-01..08 via Playwright specs and
Vitest units. Exploratory ("real person") pass covers the remainder and edge cases:
UP-03..08, REV-11 (XSS), SEC-03 (traversal), UX-03/04, and negative/abuse paths.
