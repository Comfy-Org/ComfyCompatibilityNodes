# ComfyUI-Easy-Use: Image Chooser on Nodes 2.0

Pinned commit: `d08ce763bc28e952566ecda91235709aa3fc6bbb` (1.4.2), frontend submodule
`ComfyUI-Easy-Use-Frontend` at `78258dab3be927e2e1395acb0e5c3886e2a1a897`.

## What users see

On Nodes 2.0, Image Chooser in Always Pause mode stops the run but shows no images, so
nothing can be picked, "Progress selected image" stays disabled and only Cancel works.

## Cause

The images and their click areas are drawn and computed in `onDrawBackground`, placed
from `widget.last_y`, and hit-tested in the node's `onMouseDown`. Nodes 2.0 calls none of
these for drawing, and `last_y` is not a row position there.

## The change (`upstream.patch`)

The patch is against `src/extensions/chooser.js` in
[yolain/ComfyUI-Easy-Use-Frontend](https://github.com/yolain/ComfyUI-Easy-Use-Frontend)
at the commit above. Apply it there, rebuild, and update `web_version/v2` and the
submodule pointer in ComfyUI-Easy-Use.

- **The images go in a DOM widget.** A `chooser` DOM widget under the two buttons shows
  the images in a grid, each an `<img>`. Clicking one toggles it in `selected_images`, and
  the selection is outlined green (`anti_selected` in `#F88`), as before. This works on
  both renderers.
- **The draw and click hooks are removed:** `onDrawBackground`, the `onMouseDown` hit
  test, `imagey`, `imageRects`, and the grid-layout helpers.
- **The button text goes in `widget.label`, not `widget.name`.** `name` is the widget's
  identity in Nodes 2.0, and the `clicked` guard is replaced by `disabled`, which
  both renderers honour.

Messages, the `/easyuse/image_chooser_message` route, serialization and the Python side
are unchanged.

`web_version/v1/js/image_chooser/` has the same draw-hook design. Users on v1 need the
same change there.

## Version gate

When a release ships this, set `fixed_in` in `__init__.py` to that version.
`easy imageChooser (Compat)` then becomes deprecated, and Nodes 2.0 offers the swap back
to `easy imageChooser`.
