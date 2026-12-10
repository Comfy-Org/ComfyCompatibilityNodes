# rgthree-comfy: upstream fix

The issue, patch, base commit and state are in `PACK` (`__init__.py`) and [PATCHES.md](../../PATCHES.md).

## What the author should change
The Power Lora Loader opens a row's menu (Show Info, Toggle, Move Up, Move Down, Remove) only from a right-click that `getSlotInPosition` hit-tests against the row's `last_y`. Nodes 2.0 draws each row in its own element and never runs that hit test, so a row can't be moved or removed there.

The patch:
- moves the row's menu items into `getLoraRowMenuItems(widget)`, which the right-click path still uses;
- adds a "LoRA rows" entry to the node menu (`getExtraMenuOptions`), with one submenu per row (`1. <lora> (on)`) holding that row's items, so the same callbacks are reachable on both renderers;
- wraps Toggle, Move and Remove in `emitBeforeChange` / `emitAfterChange` and marks the canvas dirty, so each is one undo step on either menu. Before, undo caught them only because closing a LiteGraph context menu captures state, which the Nodes 2.0 menu doesn't do.

It changes `src_web/comfyui/power_lora_loader.ts` and the built `web/comfyui/power_lora_loader.js` the same way.

## The stand-in
`Power Lora Loader (rgthree) (Compat)` runs the original's Python. Its frontend (`web/rgthree-comfy/`) is a pruned copy of the original's, from `power_lora_loader.js`, `utils_widgets.js` and `utils_canvas.js` at the base commit (MIT, `web/rgthree-comfy/LICENSE`). It adds the same "LoRA rows" node menu through `web/shared/rowMenu.js`. Its widgets, widget names, values and `serializeValue` match the original's, so `widgets_values` and the prompt are the same and a swap either way keeps every row.

Left out of the stand-in:
- **Show Info** and the info badge, with the lora info dialog and the colouring of a strength outside the lora's recommended range. These need rgthree's model-info service and dialog.
- The lora list comes from ComfyUI's `/models/loras`, not rgthree's `/rgthree/api/loras`, so it is ComfyUI's order.
- rgthree's node help (`?` key and menu item), the input/output layout menu (`addConnectionLayoutSupport`), loading values from API JSON (`rgthree.loadingApiJson`, which uses a timer), and dropping a workflow onto the node to import it.
- rgthree's **Power Puter** reads loras and trigger words from nodes whose class is `Power Lora Loader (rgthree)`, so it doesn't see a stand-in.

We only prepare this patch. Nothing in this repo contacts the upstream repo; `sent` means a person sent it to the author from an official Comfy account.
