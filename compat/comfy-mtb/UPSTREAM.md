# comfy_mtb: upstream fix

Base commit: b35b5d8a17c0d59e80a8b3627b679c2c1003d04f (version 0.5.4). It is both the upstream default branch head and the acceptance pin. State: prepared.

## What breaks on Nodes 2.0
- **Curve (mtb)**: dragging works unpatched. Only the end handles are clipped. The `FLOAT_CURVE` widget plots the curve edge to edge, so the handles at (0, 0) and (1, 1) are drawn half outside the widget, and Nodes 2.0 clips them because it draws the widget in its own `<canvas>`. The patch also corrects a smaller offset: the hit test subtracts `LiteGraph.NODE_WIDGET_HEIGHT` instead of using the widget's row, so on Nodes 2.0 a click at the middle of the plot adds its point at y 0.44 instead of 0.5.
- **Colour inputs: Text To Image, Batch Shape, Mask To Image (mtb)**: one click on a colour opens a picker for every colour on the node (2, 3 and 2 pickers), all writing to the clicked colour. The colour widget's `mouse()` loops over the node's `COLOR` widgets and opens a picker for each one whose `[last_y, last_y + 32]` contains the click. Nodes 2.0 draws each canvas widget in its own row canvas and leaves `last_y` at 0 for each, so every colour's range contains every click. On the classic canvas, litegraph already calls `mouse()` only on the widget under the pointer, so the loop is redundant there.
- **Note Plus (mtb)**: not patched. The edit icon, its display and the editor pass on frontend #24558, which draws `onDrawForeground` above Vue nodes, so the row tracks #24558.

## What the author should change
The patch is `upstream.patch`:

- `web/curve_widget.js`: plot inside a 10px inset (twice the handle radius), so the handles stay inside the widget. Map the pointer through the widget's own `y`, which is the widget's row on the classic canvas and on Nodes 2.0. After a point is added or moved, assign a new value and call the widget's callback, so the Nodes 2.0 canvas redraws.
- `web/mtb_widgets.js`: the colour widget's `mouse()` opens one picker, for `this`, on pointerdown. The loop over sibling colour widgets and its `last_y` test are gone. The picker itself is unchanged.

## Stand-ins
Until the author ships the patch, `Text To Image (mtb) (Compat)`, `Batch Shape (mtb) (Compat)` and `Mask To Image (mtb) (Compat)` give each colour input core's colour widget instead of mtb's:
- Python delegates to the originals as every stand-in does, so the execution and the outputs are the originals'. Only the schema differs, below.
- mtb picks its own widget only through `"widgetType": "MTB_COLOR"` on each colour input; the input type is `COLOR`, and core's `COLOR` widget wins over a pack's for that type. Each stand-in sets `core_widgets=True`, so its `INPUT_TYPES` is a deep copy of the original's with every `widgetType` removed; the original's own dict is untouched. Nothing else changes: input names, order, defaults and the `COLOR` socket type are the originals'. The frontend pairs an original with its stand-in by inputs that ignore `widgetType` (PR A, `d351c665f4`), so the Repair entry and the compatibility offer still match them.
- mtb still wraps the stand-ins, because its `beforeRegisterNodeDef` matches on the `COLOR` input type: it sets `serialize_widgets` (already the default) and an instance `onRemoved` that removes mtb widget elements, which core widgets don't have. Its "Convert to input" menu and its colour `mouse()` both match `w.type === 'COLOR'`; core's widget type is `color`, so neither touches the stand-ins. The stand-ins have no `onRemoved` of their own, so mtb's instance property shadows nothing.
- The pack is found under its registry id `comfy-mtb` or its clone name `comfy_mtb` (`other_folders`).
- No stand-ins for Batch 2D Transform and Color Input (mtb): each has one colour, so a click opens one picker.

Values are strings in both widgets and `widgets_values` keeps the same order, so a swap either way keeps every colour. mtb's Python reads a colour's first six hex digits (`hex_to_rgb`), and Text To Image passes it to PIL, which also takes CSS names. Two limits:
- Alpha: core's picker has an alpha slider on Nodes 2.0, and no input option hides it (`useColorWidget` passes no spec options to the widget; `WidgetColorPicker.vue` shows alpha unless the format is `int`, which stores a number). With alpha left at 100% the picker stores `#rrggbb`, seven characters (`applyAlpha` in the design-system `ColorPicker.vue` returns the hex unchanged at 100). Below 100% it stores `#rrggbbaa`. mtb's Python ignores the alpha digits, but after a swap back to the original, mtb's swatch draws it, but mtb's native `<input type=color>` opens at black for an eight-digit value; the stored value is kept until a colour is picked.
- Names: Text To Image defaults to `black` and `white`. Core's picker shows them as hex and keeps the stored name until the colour is picked.

## SKIPs
- **Help "?" popup**: SKIP. The core node help panel does the same job on Nodes 2.0.
- **Curve**: SKIP. Dragging works unpatched on Nodes 2.0, and only the end handles are clipped. A compat node would need its own global widget type, because `FLOAT_CURVE` is registered by the pack for every node.

## Evidence
Frontend main d1983d5710, the two Curve tests in `upstream.mtb.spec.ts` (Curve handles whole inside the widget, a click adds a point under the pointer). The `curve_widget.js` hunk is byte-identical to the one these runs used; the Note+ hunk they also covered has since been dropped.

| Setup | classic | Nodes 2.0 |
|---|---|---|
| Upstream HEAD + `upstream.patch`, no compat pack | 2/2 pass | 2/2 pass |
| Upstream HEAD, unpatched, no compat pack | 1/2 pass (handles drawn outside the widget row) | 0/2 pass (57 handle pixels against more than 125 for two whole handles, the point lands at y 0.44 instead of 0.5) |

Colour pickers: last_y probe v2 (DIRK4, build 11, pristine pack) opens 2 pickers per click on Nodes 2.0. `probe.mtbColor.spec.ts` (one picker per click on the stand-ins, a lossless swap both ways, seven-character value at full alpha) is pending.

We only prepare this patch. Nothing in this repo contacts the upstream repo; `sent` means a person sent it to the author from an official Comfy account.
