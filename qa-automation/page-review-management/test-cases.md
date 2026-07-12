# Page Review Management Master Test Cases

Updated: 2026-07-12

## PRM-001 Owner arrangement and visibility

Precondition: an owner has a ready three-page concept version.

1. Open the concept detail page and choose **Manage pages**.
2. Move the entry page down using the accessible move control.
3. Disable a non-entry page and save.
4. Refresh the page.

Expected: the order persists, the disabled page remains available for re-enabling, the enabled count is correct, and one audit event/revision is recorded.

## PRM-002 Validation and concurrency

Verify the server rejects duplicate, missing, foreign-version, zero-enabled, unauthorized, and stale-revision payloads without partial page changes.

## PRM-003 Internal reviewer enforcement

Open the configured version as a reviewer.

Expected: navigation and page count use enabled pages in saved order; a stale disabled page id falls back with a notice; direct disabled HTML and disabled-page comment submission are denied; management controls are absent.

## PRM-004 Guest enforcement and version pinning

Create a share after configuration, open it as a guest, then upload another version.

Expected: the share remains pinned to its original version, lists enabled pages in saved order, cannot directly load disabled HTML, and cannot comment on a disabled page.

## PRM-005 Re-enable without data loss

Re-enable a page that has historical comments.

Expected: the page returns to its saved position and its files/comments remain intact.

## PRM-006 Generated index and export

Configure a version containing an app-generated review index and generate an export.

Expected: index cards contain only enabled non-index pages in saved order; exports use schema 1.1 and retain every page/comment with visibility, version, order, and revision fields.

## PRM-007 Accessibility and responsive behavior

Run management at desktop and mobile sizes using mouse/touch controls and keyboard-only move buttons.

Expected: controls remain reachable without horizontal overflow, focus follows the moved row, labels expose state/page name, and save/error messages are announced.
