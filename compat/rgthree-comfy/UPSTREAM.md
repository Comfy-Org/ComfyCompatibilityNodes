# rgthree-comfy: upstream fix

The issue, patch, base commit and state are in `PACK` (`__init__.py`) and [PATCHES.md](../../PATCHES.md).

## What the author should change
The Power Lora Loader opens a row's menu (Show Info, Toggle, Move Up, Move Down, Remove) only from a right-click that `getSlotInPosition` hit-tests against the row's `last_y`. Nodes 2.0 draws each row in its own element and never runs that hit test, so a row can't be moved or removed there.

`upstream.patch` is a two-commit series, written by hand with `scripts/make_patch.py`'s `git format-patch` flags, because `make_patch.py` writes one commit. Apply both at the base commit with `git am --keep-cr upstream.patch`; `--keep-cr` keeps the CRLF line endings of rgthree's files:
1. **List each Power Lora Loader row in the node menu** (`src_web/comfyui/power_lora_loader.ts` and its built `web/comfyui/power_lora_loader.js`):
   - the row's menu items move into `getLoraRowMenuItems(widget)`, which the right-click path still uses;
   - the node menu (`getExtraMenuOptions`) gets a "LoRA rows" entry with one submenu per row (`1. <lora> (on)`) holding that row's items, so the same callbacks are reachable on both renderers. Nested submenus show in the Nodes 2.0 menu from ComfyUI frontend #23442 (about v1.61.12) on;
   - Toggle, Move and Remove are each wrapped in `emitBeforeChange` / `emitAfterChange` and mark the canvas dirty, so each is one undo step on either menu. Before, undo caught them only because closing a LiteGraph context menu captures state, which the Nodes 2.0 menu doesn't do;
   - each item finds its row when clicked and does nothing once the row is gone. Before, a menu built before the rows changed acted on the index it was built with, and a stale Remove deleted the "➕ Add Lora" button.
2. **Let Power Puter read loras from the Power Lora Loader's compatibility stand-in** (`py/power_puter.py`): Comfy's compatibility pack registers a `Power Lora Loader (rgthree) (Compat)` stand-in that runs this loader's Python, and Power Puter's `loras` and `triggers` look nodes up by class name, so `_SPECIAL_FUNCTIONS` gets that class as a second key for the loader's functions.

Checks at the base commit: the series applies with `git am --keep-cr`, the built JS passes `node --check`, and `tsc --noEmit` with the repo's `tsconfig.json` reports no error the base commit doesn't already report (it reports 43 at the base commit with `@comfyorg/comfyui-frontend-types` 1.59.1).

We only prepare this patch. Nothing in this repo contacts the upstream repo; `sent` means a person sent it to the author from an official Comfy account.
