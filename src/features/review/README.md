# Review Feature

Prototype viewer, annotation overlay, comments, replies, statuses, and image attachments.

The review canvas shares the guest share viewer's zoom and fullscreen controls
(`@/components/prototype/zoom`): zoom in/out, Fit, actual size, two-finger pinch on touch
devices, and a fullscreen mode with the same toolbar. Pins are stored relative to the canvas
container, so content zoom does not affect pin coordinates. Dropping a pin while fullscreen
exits fullscreen so the comment form is immediately usable.
