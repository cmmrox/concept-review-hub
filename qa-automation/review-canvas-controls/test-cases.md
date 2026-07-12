# Review Canvas Zoom And Fullscreen Master Test Cases

Updated: 2026-07-12

## RC-001 Zoom controls

Open a READY concept's review page. Verify the zoom toolbar (zoom out, level, zoom in, Fit,
100%) renders above the canvas. Click 100% then zoom out.

Expected: the level reads 100% then 90%, and the prototype document's CSS zoom matches (0.9).
Fit is the default mode and is marked pressed; Min 10% and max 200% disable the respective
buttons.

## RC-002 Fit to viewer

Load a prototype wider than the canvas and click Fit.

Expected: the whole page becomes visible at a reduced percentage; resizing the canvas (viewport
preset switch or window resize) re-fits automatically while Fit mode is active.

## RC-003 Fullscreen mode

Click Fullscreen. Expected: the canvas fills the screen with a dark toolbar containing the page
title, viewport presets, Place pin, zoom controls, and Exit fullscreen. Esc and the Exit button
both restore the normal layout.

## RC-004 Pin flow under zoom and fullscreen

Zoom to any level, enable Place pin, and click the canvas. Expected: the draft pin lands where
clicked and the comment form enables. In fullscreen, dropping a pin exits fullscreen with the
draft retained so the form is immediately usable. Existing pins keep their positions regardless
of zoom level.

## RC-005 Mobile behavior

On a mobile viewport, verify the toolbar wraps without horizontal page overflow, two-finger
pinch zooms the prototype, and fullscreen remains usable with the compact toolbar.

## RC-006 Share viewer parity (regression)

The guest share viewer keeps identical zoom and fullscreen behavior — both viewers consume the
same `@/components/prototype/zoom` module.
