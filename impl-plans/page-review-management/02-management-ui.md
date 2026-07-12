# Stage 02 - Management Experience

Status: Completed

## Goal

Give owners/admins an accessible, responsive way to arrange and enable/disable all pages of a selected concept version.

## Implementation Steps

1. Make the Pages panel version-aware instead of always managing only the current version.
2. Add a client `PageManager` initialized from server data and revision. Keep edits local until Save.
3. Implement drag sorting with an accessible sortable library after dependency review, plus always-visible Move up/Move down controls for keyboard and assistive technology.
4. Add explicit Enabled/Disabled switches, muted disabled rows, effective Entry badge, enabled/total summary, comment counts, and privileged Preview.
5. Add Save and Cancel. Disable Save when unchanged or invalid, show pending state, retain local state on failure, and announce results.
6. Warn before route/version changes when edits are unsaved. On stale revision, preserve the draft and present Reload latest rather than silently overwriting.
7. Hide management controls from reviewers while keeping the read-only ordered page list appropriate to their role.

## Tests

- Component: reorder by drag, buttons, and keyboard; toggle both directions; last-enabled validation; dirty/cancel/save states; stale response; focus retention; responsive stacking.
- Integration: server-rendered permissions and selected-version data.
- Playwright: owner rearranges and disables pages, refresh proves persistence, enables one again, reviewer has no controls, keyboard-only reorder, narrow viewport.

## Verification

```bash
npm run typecheck
npm run lint
npm run test:unit
npx playwright test tests/e2e/page-management.spec.ts
```

## Risks

- Drag-only controls are not acceptable; keyboard alternatives are required.
- Do not auto-save each movement because it creates noisy audit events and partial intent.
- The list should remain performant for large concepts; avoid one server request per row.
