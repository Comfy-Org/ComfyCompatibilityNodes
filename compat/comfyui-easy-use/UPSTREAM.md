# ComfyUI-Easy-Use: upstream fix

The issue, patch, base commit and state are in `PACK` (`__init__.py`) and [PATCHES.md](../../PATCHES.md).

## What the author should change
- **Interrupt** (in `upstream.patch`): `wait_for_chooser` in `py/libs/chooser.py` now also stops waiting when the run is interrupted (`mm.processing_interrupted()`), and clears the interrupt flag before raising. Before, only the frontend's cancel message ended the wait, and the frontend sends it only for nodes whose type is exactly `easy imageChooser`.
- **Picking images** (not in the patch yet): the images are drawn in `onDrawBackground` and hit-tested in `onMouseDown`, which Nodes 2.0 never calls. The fix belongs in `src/extensions/chooser.js` in ComfyUI-Easy-Use-Frontend, and should use the frontend's own way to pick from a node's preview images once that exists. Until then the compatible stand-in shows the images in a DOM widget.

We only prepare this patch. Nothing in this repo contacts the upstream repo; `sent` means a person sent it to the author from an official Comfy account.
