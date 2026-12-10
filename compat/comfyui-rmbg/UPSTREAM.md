# ComfyUI-RMBG: upstream fix

The issue, patch, base commit and state are in `PACK` (`__init__.py`) and [PATCHES.md](../../PATCHES.md).

Base commit: 4d738d23aef4dbdd2951fa0fc1d454dcef19ca61 (version 3.3.1), the acceptance pin. State: prepared.

## What breaks
**Canvas (RMBG)** (`AILab_Canvas`) sets its own height to a header height plus the panel (`DOM_CHROME_HEIGHT` plus the stage) plus 10 px. The header height is `domWidget.last_y`, the panel's y position, which the panel's `draw` records. `draw` also corrects `node.size[1]` on every frame. Nodes 2.0 never calls a widget's `draw`, so `last_y` is never set and the node keeps the fallback estimate in `getNativeHeaderHeight`. That estimate counts every input as a 20 px slot row, including the input slots of the four widgets the node hides (`canvas_width`, `canvas_height`, `canvas_state`, `fit_background_size`), and 24 px per visible widget. The panel's own row is a fixed `computeSize` height, so the extra height is empty space under the panel: 136 px on Nodes 2.0 in the last_y probe (v2), against a limit of 40. The classic canvas fits, because `draw` corrects the height on the first frame. Resizing has the same fault: `onResize` derives the stage height from the new node height minus the same header estimate.

## What the author should change
Take the node height from `computeSize`, not from the drawn position:
- `heightForStage(h)`: the default `LGraphNode.computeSize` height, which measures every visible row, slots and widgets, and the panel through `domWidget.computeSize`, with the current stage height swapped for `h`. `setCanvasDimensions`, the node's minimum size (`computeSize`) and `onResize` all use it. `getNativeHeaderHeight`, the `draw` wrapper and `last_y` go, and with them `BOTTOM_SPACING`.
- `domWidget.computeSize` returns `DOM_CHROME_HEIGHT` plus the stage's actual height (`currentH`). Before, with a background image it recomputed the height from the width it was given.
- Adding a layer slot (`addInput` calls `expandToFitContent`, then `onResize`) keeps the stage and grows the node around it. Removing one shrinks the node to the remaining rows. Before, the classic canvas did both by drawing.

- The `executed` listener on the api becomes per node: each Canvas adds it in `onAdded` and removes it in `onRemoved`, once (a second add or remove does nothing), so configure, paste, undo (which clears the graph, calling `onRemoved`, and adds new nodes) and deleting a node leave exactly one listener per Canvas in a graph. It resolves the event's id (`display_node`, else `node`, as the frontend's own `executed` handler does) to a node and reloads an input when that node feeds it. Inside a subgraph the id is an execution path such as `12:5`: the subgraph instances on the path come from the root graph's `resolveSubgraphIdPath`, the frontend's own lookup, and the last id is looked up in that instance's subgraph. The frontend's `getNodeByExecutionId`, which previews use, is not reachable from an extension. So an upstream node in the same subgraph triggers the reload, and a root node with the same local number doesn't. Every instance of a subgraph shares one Canvas node, so a run through any instance reloads it.
- `tryLoadUpstreamImage` reads the link and the upstream node from the Canvas's own graph (`node.graph`), not the root graph, so it finds the right image inside a subgraph.
- `onConfigure` restores the saved `canvas_height` before it sizes the stage, as it already did the width. Before, the stage kept the 360 default, so a Canvas saved at another height, swapped back from the stand-in, came back 360 high with its layers refitted (328 → 360 in the swap probe on Nodes 2.0).

How the original's listener differed: it was one module-level listener for the page's lifetime; it scanned only the root graph (`app.graph.findNodesByType`, `app.graph.links`), so a Canvas inside a subgraph never reacted; and it compared `link.origin_id === detail.node`. The server sends `detail.node` as a string. On released frontends (1.47 checked) node ids are numbers, so that comparison never matched and the reload never ran; on current development frontends node ids are strings and it matched at the root. The per-node listener resolves the node instead of comparing ids, so the reload runs on both, and in subgraphs.

No new timers. On the classic canvas the node ends 12 px under the panel (the default widget gap and margin) instead of 10. On Nodes 2.0 the body rows are a little taller than LiteGraph's, so Nodes 2.0 draws the node at its content height, just above `node.size`, and leaves nothing empty.

The fix is in `upstream.patch` (`web/js/Canvas.js`).

## Stand-in
Until the author ships the patch, `AILab_Canvas (Compat)` carries the same fix. Its frontend code, `web/comfyui-rmbg/canvas.js`, is the patched `Canvas.js` copied under the pack's GPL-3.0 licence (`LICENSE` there), registered for the stand-in only. Its per-node `executed` listener is in `upstreamExecuted.js`, which `tests/web/rmbgUpstreamExecuted.test.mjs` covers: another node's execution doesn't touch a Canvas, the node feeding an input reloads only that input, inside a subgraph an upstream node in the same subgraph reloads and a same-numbered root node doesn't, and a second add or remove does nothing. It adds no timers. The Python side is the usual delegate: schema and execution come from the original class, so a swap keeps every link and widget value.

We only prepare this patch. Nothing in this repo contacts the upstream repo; `sent` means a person sent it to the author from an official Comfy account.
