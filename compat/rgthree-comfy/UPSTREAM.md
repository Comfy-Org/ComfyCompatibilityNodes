# rgthree-comfy: upstream fix

The issue, patch, base commit and state are in `PACK` (`__init__.py`) and [PATCHES.md](../../PATCHES.md).

## What the author should change
The Power Lora Loader opens a row's menu (Show Info, Toggle, Move Up, Move Down, Remove) only from a right-click that `getSlotInPosition` hit-tests against the row's `last_y`. Nodes 2.0 draws each row in its own element and never runs that hit test, so a row can't be moved or removed there.

The patch:
- moves the row's menu items into `getLoraRowMenuItems(widget)`, which the right-click path still uses;
- adds a "LoRA rows" entry to the node menu (`getExtraMenuOptions`), with one submenu per row (`1. <lora> (on)`) holding that row's items, so the same callbacks are reachable on both renderers;
- wraps Toggle, Move and Remove in `emitBeforeChange` / `emitAfterChange` and marks the canvas dirty, so each is one undo step on either menu. Before, undo caught them only because closing a LiteGraph context menu captures state, which the Nodes 2.0 menu doesn't do;
- makes each item find its row when clicked and do nothing once the row is gone, and makes Toggle set the state its label shows. Before, a menu built before the rows changed acted on the index it was built with, and a stale Remove deleted the "➕ Add Lora" button;
- lets **Power Puter** read loras and trigger words from a node whose class is `<name> (Compat)` as from `<name>`, and lets dropping a workflow onto a node treat the stand-in's rows as variable in number, as it already does for the original.

It changes `src_web/comfyui/power_lora_loader.ts`, `src_web/comfyui/feature_import_individual_nodes.ts`, their built `web/comfyui/` files the same way, and `py/power_puter.py`. The TypeScript was not type-checked; the built JS passes `node --check`.

## The stand-in
`Power Lora Loader (rgthree) (Compat)` runs the original's Python. Its frontend (`web/rgthree-comfy/`) is a pruned copy of the original's, from `web/comfyui/power_lora_loader.js`, `base_node.js`, `utils_widgets.js`, `utils_canvas.js`, `utils_menu.js` and `web/common/shared_utils.js` at the base commit (MIT, `web/rgthree-comfy/LICENSE`). It adds the same "LoRA rows" node menu through `web/shared/rowMenu.js`. That menu nests a submenu inside a submenu, which the Nodes 2.0 menu shows from ComfyUI frontend #23442 (about v1.61.12) on.

Its widgets, widget names, values and `serializeValue` match the original's, so `widgets_values` and the prompt are the same. A swap (the load prompt, **Repair** or **Use Original Node**) does not yet keep the rows, though: it creates the other node fresh and copies only the widgets that node already has, so the `lora_N` rows are dropped, and with no named values the lora values land on the divider and the button. That needs a frontend that configures a swapped node from the saved one (FRONT-5193; unmerged, in ComfyUI frontend commit cd9fdfc3c6).

It uses rgthree's own modules for:
- Show Info, and the lora info behind the info badge and the colouring of a strength outside the lora's recommended range: `LORA_INFO_SERVICE` (`/rgthree/common/model_info_service.js`), the `show_info_badge` setting (`/rgthree/config.js`) and `RgthreeLoraInfoDialog` (`dialog_info.js`). The range check itself is copied;
- the lora list, in rgthree's order: `rgthreeApi.getLoras()` (`/rgthree/common/rgthree_api.js`). The chooser that shows it is copied;
- node help: `RgthreeHelpDialog` (`/rgthree/common/dialog.js`) for the `?` key and the menu item, which `addHelpMenuItem` (`utils.js`) adds. The help text is copied;
- the connections layout menu: `addConnectionLayoutSupport` (`utils.js`);
- loading values from API JSON: `rgthree.loadingApiJson` (`rgthree.js`), read when the node is added rather than after a timer.

The `/rgthree/...` modules are imported with `import()` when the stand-in's type registers, so the file still loads without rgthree, by relative paths that resolve to the URLs rgthree's own modules import them by; one that fails to load is left out, with a console warning. `rgthree.js`, `utils.js` and `dialog_info.js` sit in rgthree's extension folder, so the stand-in gets them through `originalModule(['rgthree-comfy'], file)` (`compatExtension.js`), which imports each by the URL the extension loader used. Without that folder loaded, each is null and the stand-in leaves out Show Info's dialog, the help menu item (`?` still opens help), the layout menu and API JSON loading. Either way each is the module instance already running, so nothing of rgthree's runs twice. These imports reach outside `web/`. The same instance matters: `utils.js` replaces `api.getNodeDefs` when it first runs.

The drawing, widget, lora chooser and row helpers (13 functions and classes from `utils_canvas.js`, `utils_widgets.js`, `utils_menu.js` and `shared_utils.js`) stay copies, though rgthree serves them, because the stand-in must still draw and edit its rows when `originalModule` gives null or a route fails to load.

Dropping a workflow onto the stand-in already runs rgthree's own import, which hooks every node type.

Until rgthree takes the patch, Power Puter's `loras` and `triggers` don't recognise the stand-in, and dropping a workflow onto it finds the node only if the row counts match.

Remove only takes the row out of `node.widgets`, as the original does. It doesn't call `removeWidget`, so the row's value entry in the frontend's widget store stays behind.

Left out of the stand-in, among others:
- rgthree's own `nodeCreated` extension hook (`rgthree.invokeExtensionsAsync`), so other rgthree features that use it don't see the stand-in;
- key events other than `?` (rgthree's key-state service);
- the `mode` hook (`onModeChange`), the `configuring` flag and the structured clone of properties in `clone()`;
- the initial 1.5× width.

We only prepare this patch. Nothing in this repo contacts the upstream repo; `sent` means a person sent it to the author from an official Comfy account.
