# Review Canvas Zoom And Fullscreen Master Test Cases

Updated: 2026-07-13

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
title, viewport presets, Annotate, zoom controls, and Exit fullscreen. Esc and the Exit button
both restore the normal layout.

## RC-004 Annotate flow under zoom and fullscreen

Zoom to any level, enable Annotate, and click an element in the prototype. Expected: the element
is highlighted, the selected-element chip appears, and the comment form enables. In fullscreen,
selecting an element exits fullscreen with the draft retained so the form is immediately usable.
Existing annotation markers keep their positions regardless of zoom level.

## RC-007 Pin anchoring through zoom and scroll

Create an element annotation on an element far down a page that is taller than the canvas
(annotating in a scrolled and/or zoomed state must work). Expected: the numbered pin renders
centered on the annotated element, and stays locked to it while zooming in/out, using Fit or
100%, scrolling the prototype, and switching viewport presets. When the annotated element is
scrolled out of the visible canvas, its pin hides instead of floating over unrelated content,
and reappears on the element once it is scrolled back into view. The draft selection highlight
follows the same rules before the comment is submitted. Pins anchor to the comment's stored CSS
selector; if the selector no longer matches (e.g. a newer prototype version), the pin falls back
to the comment's stored document coordinates.

## RC-005 Mobile behavior

On a mobile viewport, verify the toolbar wraps without horizontal page overflow, two-finger
pinch zooms the prototype, and fullscreen remains usable with the compact toolbar.

## RC-006 Share viewer parity (regression)

The guest share viewer keeps identical zoom and fullscreen behavior — both viewers consume the
same `@/components/prototype/zoom` module.
