# comfy_mtb: upstream fix

Base commit: b35b5d8a17c0d59e80a8b3627b679c2c1003d04f (version 0.5.4). It is both the upstream default branch head and the acceptance pin. State: prepared.

This folder has no compat nodes. Every item is a SKIP, so the folder only carries the patch.

## What breaks on Nodes 2.0
- **Curve (mtb)**: dragging works unpatched. Only the end handles are clipped. The `FLOAT_CURVE` widget plots the curve edge to edge, so the handles at (0, 0) and (1, 1) are drawn half outside the widget, and Nodes 2.0 clips them because it draws the widget in its own `<canvas>`. The patch also corrects a smaller offset: the hit test subtracts `LiteGraph.NODE_WIDGET_HEIGHT` instead of using the widget's row, so on Nodes 2.0 a click at the middle of the plot adds its point at y 0.44 instead of 0.5.
- **Note Plus (mtb)**: the edit icon is drawn in `onDrawForeground` and hit in `onMouseDown`, which Nodes 2.0 never calls. Double-clicking the note still opens the editor, but the context menu has no entry that opens it.

## What the author should change
The patch is `upstream.patch`:

- `web/curve_widget.js`: plot inside a 10px inset (twice the handle radius), so the handles stay inside the widget. Map the pointer through the widget's own `y`, which is the widget's row on the classic canvas and on Nodes 2.0. After a point is added or moved, assign a new value and call the widget's callback, so the Nodes 2.0 canvas redraws.
- `web/note_plus.js`: add an "Edit" entry to `getExtraMenuOptions` that opens the editor. The classic menu and the Nodes 2.0 menu both show it.

## SKIPs
- **Note+ edit icon**: SKIP. Double-clicking the note opens the editor on Nodes 2.0, and the patch adds the "Edit" menu entry.
- **Help "?" popup**: SKIP. The core node help panel does the same job on Nodes 2.0.
- **Curve**: SKIP. Dragging works unpatched on Nodes 2.0, and only the end handles are clipped. A compat node would need its own global widget type, because `FLOAT_CURVE` is registered by the pack for every node.

## Evidence
Frontend main d1983d5710, `upstream.mtb.spec.ts` (Curve handles whole inside the widget, a click adds a point under the pointer, Note+ menu "Edit" opens the editor):

| Setup | classic | Nodes 2.0 |
|---|---|---|
| Upstream HEAD + `upstream.patch`, no compat pack | 3/3 pass | 3/3 pass |
| Upstream HEAD, unpatched, no compat pack | 1/3 pass (handles drawn outside the widget row, no "Edit") | 0/3 pass (57 handle pixels against more than 125 for two whole handles, the point lands at y 0.44 instead of 0.5, no "Edit") |
