# ComfyUI-mxToolkit: upstream fix

The issue, patch, base commit and state are in `PACK` (`__init__.py`) and [PATCHES.md](../../PATCHES.md).

## What the author should change
- **Seed and Stop** (in `upstream.patch`): add the run button with `node.addTitleButton({name, text, label, iconClass})` and handle it in `onTitleButtonClick`, instead of drawing it in `onDrawForeground` and hit-testing the title in `onMouseDown`. Nodes 2.0 renders the node header in DOM, so a drawn button is invisible there. The classic canvas draws `text`; Nodes 2.0 shows `iconClass` in the header (ComfyUI frontend #24644), so the patch is visible on Nodes 2.0 only with a frontend that includes it.
  - Lost compared with the drawn button: Seed's Shift+click "+1" (the title-button click carries no pointer event), the hover highlight, and the button on collapsed nodes.
- **Slider and Slider2D** (not in the patch yet): draw the slider as a widget instead of in `onDrawForeground`, which Nodes 2.0 never calls.

We only prepare this patch. Nothing in this repo contacts the upstream repo; `sent` means a person sent it to the author from an official Comfy account.
