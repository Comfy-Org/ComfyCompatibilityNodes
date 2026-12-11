# deno-custom-nodes: Resize Box on Nodes 2.0

Pinned commit: `e5b4fe12eddd114164b74e1898f6d7150ee34762` (version 0.7.129).
Patch: `upstream.patch` (`web/js/deno_res_helper.js`, plus `tests/js/resize_box_display_harness.mjs`). Apply with `git apply upstream.patch`; `node tests/js/resize_box_display_harness.mjs` still passes.

## What users see on Nodes 2.0

(Deno) Resize Box (`DenoResolutionSetup`) shows no size summary (dimensions, ratio, megapixels) and no crop preview. With "Crop Position (Fill)" the crop box can't be seen or dragged, so `crop_x`, `crop_y` and `crop_zoom` can't be set.

## Why

The card is painted in `onDrawForeground`, and the crop drag runs through `onMouseDown`, `onMouseMove` and `onMouseUp` with node-local positions. Nodes 2.0 renders nodes as page elements: it never calls node draw hooks, and it doesn't forward `onMouseUp` (FRONT-4441, FRONT-4442).

## The change

- The card is now a DOM widget (`resolution_preview`, `serialize: false`, minimum height 158 px). It holds its own `<canvas>` for the preview and a text line for the summary. The existing drawing code (`drawAspectPreview` and helpers) draws into that canvas unchanged, in canvas coordinates.
- The crop and corner-anchor drags use pointer events on that canvas, with pointer capture. The same hit-test and update functions write `crop_x`, `crop_y` and `crop_zoom` through `setWidgetValue`, as before.
- `onDrawForeground` and the `onMouse*` overrides are removed. `computeSize` no longer adds 158 px, because the widget reserves its own height.
- The preview repaints on every `requestNodeRedraw`, on resize, and when a cheap signature changes (polled every 250 ms). The signature covers widget values, the linked source image and the drag state, so upstream changes like a new image on the linked LoadImage still show.
- It works the same on the classic canvas and on Nodes 2.0, so no renderer check is needed.
- Outside the app (no `addDOMWidget` or no `document`, as in the harness), the widget is skipped.
- The harness now asserts that node mouse hooks are left alone and no draw hook is installed, instead of the old `onMouseDown`/`onMouseUp` crop handling.

Note for tests: `node.__denoCropPreview` rectangles are now in preview-canvas coordinates, not node-local ones.

## Version gate

ComfyCompatibilityNodes offers `DenoResolutionSetup (Compat)` only while the installed deno-custom-nodes is 0.7.129 or older. Set `fixed_in` to the first release that contains this patch. From that version on, the compatibility pack offers to swap back to `DenoResolutionSetup`.
