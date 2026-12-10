# ComfyUI-mxToolkit: upstream fix

The issue, patch, base commit and state are in `PACK` (`__init__.py`) and [PATCHES.md](../../PATCHES.md).

## What the author should change
Draw the slider as a DOM widget instead of in `onDrawForeground`, which Nodes 2.0 never calls.

We only prepare this patch. Nothing in this repo contacts the upstream repo; `sent` means a person sent it to the author from an official Comfy account.
