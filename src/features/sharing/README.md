# Sharing Feature

Restricted concept share links, guest access, guest comments, expiry, password gates, access logs, and a responsive concept viewer.

## Guest concept viewing

The shared viewer starts in Fit mode so the complete concept page is visible whenever its aspect ratio permits. Reviewers can switch between Fit, 100% actual size, and custom zoom from 10% to 200% with the visible zoom controls. Fit is recalculated when the viewer or fullscreen viewport changes size.

Desktop and mobile reviewers use the same controls. Touch devices also support a two-finger pinch gesture inside the prototype iframe; one-finger interaction remains available for scrolling and using the prototype. Fullscreen keeps page navigation, zoom, and exit actions visible, with a two-row compact toolbar on narrow screens.

The guest prototype files are same-origin, sandboxed documents. The viewer applies zoom only to the active iframe document and restores Fit for each newly loaded page. Transparent prototype canvases use a white viewer background, while explicit concept backgrounds are preserved.
