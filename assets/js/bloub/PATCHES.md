# Vendored player patches

Source: `@meowsora/bloub-core` 3.0.1 (MIT), https://github.com/meowsora/bloub

Local changes to `dist/` kept here so upgrades can re-apply them:

## `player/pointer.js` — page-wide cursor follow

- Listen for `pointermove` / `pointerdown` / `pointerup` on the window instead
  of the canvas, and clear gaze when the pointer leaves the document.
- Clamp gaze offsets to the canvas edges instead of discarding pointers outside
  the canvas, so the eyes follow the cursor anywhere on the page.
- Contact tracking (plush brushing) still filters to the canvas bounds.
