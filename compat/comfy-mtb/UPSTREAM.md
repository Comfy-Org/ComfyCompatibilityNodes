# comfy_mtb: upstream fix

Base commit: b35b5d8a17c0d59e80a8b3627b679c2c1003d04f (version 0.5.4). It is both the upstream default branch head and the acceptance pin. State: prepared.

This folder has no compat nodes. Every item is a SKIP, so the folder only carries the patch.

## What breaks on Nodes 2.0
- **Curve (mtb)**: dragging works unpatched. Only the end handles are clipped. The `FLOAT_CURVE` widget plots the curve edge to edge, so the handles at (0, 0) and (1, 1) are drawn half outside the widget, and Nodes 2.0 clips them because it draws the widget in its own `<canvas>`. The patch also corrects a smaller offset: the hit test subtracts `LiteGraph.NODE_WIDGET_HEIGHT` instead of using the widget's row, so on Nodes 2.0 a click at the middle of the plot adds its point at y 0.44 instead of 0.5.
- **Note Plus (mtb)**: not patched. The edit icon, its display and the editor pass on frontend #24558, which draws `onDrawForeground` above Vue nodes, so the row tracks #24558.

## What the author should change
The patch is `upstream.patch`:

- `web/curve_widget.js`: plot inside a 10px inset (twice the handle radius), so the handles stay inside the widget. Map the pointer through the widget's own `y`, which is the widget's row on the classic canvas and on Nodes 2.0. After a point is added or moved, assign a new value and call the widget's callback, so the Nodes 2.0 canvas redraws.

## SKIPs
- **Help "?" popup**: SKIP. The core node help panel does the same job on Nodes 2.0.
- **Curve**: SKIP. Dragging works unpatched on Nodes 2.0, and only the end handles are clipped. A compat node would need its own global widget type, because `FLOAT_CURVE` is registered by the pack for every node.

## Evidence
Frontend main d1983d5710, the two Curve tests in `upstream.mtb.spec.ts` (Curve handles whole inside the widget, a click adds a point under the pointer). The `curve_widget.js` hunk is byte-identical to the one these runs used; the Note+ hunk they also covered has since been dropped.

| Setup | classic | Nodes 2.0 |
|---|---|---|
| Upstream HEAD + `upstream.patch`, no compat pack | 2/2 pass | 2/2 pass |
| Upstream HEAD, unpatched, no compat pack | 1/2 pass (handles drawn outside the widget row) | 0/2 pass (57 handle pixels against more than 125 for two whole handles, the point lands at y 0.44 instead of 0.5) |
