# Comfyui_TTP_Toolset: upstream fix

Base commit: c8889e40e90e293226cc6810c7d27b9c17300da6 (version 1.0.5). It is both the upstream default branch head and the acceptance pin. State: prepared.

## What breaks on Nodes 2.0
**TTP_Smart_Tile_Interactive_Crop_Experimental** (NC-14): the Smart Tile editor is a DOM widget whose row height comes from a `widget.computeSize` override, and hidden helper widgets get `computeSize = () => [0, -4]`. Nodes 2.0 lays rows out from the DOM widget options and ignores `computeSize`, so the editor is drawn too high. It covers `auto_detect_mode` through `auto_max_tiles`, and its bottom button rows run past the node.

## What the author should change
Declare the editor's height through the DOM widget options and let the node refit when the editor's content changes. The patch is `upstream.patch`, in `web/js/ttp_smart_tile_interactive.js`:

- `addDOMWidget("smart_tile_editor", ...)` gets `getMinHeight`, measured from the editor's content. The `widget.computeSize` override is removed.
- Hidden helper widgets use only `widget.hidden`. The `computeSize = () => [0, -4]` override is removed.
- A `ResizeObserver` on the editor refits the node with `node.setSize` when the measured height changes, for example after an image loads or a tile is added.

## SKIPs
TTP_Smart_Tile_Loop_Source_Experimental gets no compat type. Its start button is custom drawn on the classic canvas. On Nodes 2.0 it shows as a standard button and works, and the layout survey has no finding for it. The compat JS leaves the loop source to the original pack, so a loop event is not handled twice.

## Compat nodes
`TTP_Smart_Tile_Interactive_Crop_Experimental (Compat)` runs the original Python node. Its code in `web/comfyui_ttp_toolset/` is the patched editor, derived from the pack (MIT, see `web/comfyui_ttp_toolset/LICENSE`), and acts only on the compat type. The loop source code is left out of it.

## Evidence
Frontend main d1983d5710. `compat.ttp_tts.spec.ts` checks that the editor stays inside the node below the title, covers no other widget, that its visible controls are not under anything, and that **Add tile** adds a tile. With `NC14_ORIGINAL_TYPES=1` it runs the same checks on the original type.

| Setup | Result |
|---|---|
| Pinned original + compat node (`compat.ttp_tts.spec.ts`) | classic 2/2, Nodes 2.0 2/2 |
| Upstream head + `upstream.patch`, no compat pack (`compat.ttp_tts.spec.ts` on the original type) | classic 2/2, Nodes 2.0 2/2 |
| Upstream head + `upstream.patch`, no compat pack (layout survey row) | No covered controls, and sizes match (classic 1094 px, Nodes 2.0 1126 px). Left: the upload button (by design), and probe clicks at fixed points of the row that hit editor controls at 10% and 30% on Nodes 2.0 but at 70% and 90% on classic, because the two renderers lay the editor out at slightly different sizes. |
| Upstream head, unpatched (`compat.ttp_tts.spec.ts` on the original type) | classic 2/2, Nodes 2.0 0/2: the editor ends 99 px below the node, and **Add tile** cannot be clicked |
| Upstream head, unpatched (layout survey row) | 6 covered controls (`auto_detect_mode` to `auto_max_tiles`), and the editor does not respond on Nodes 2.0 |
