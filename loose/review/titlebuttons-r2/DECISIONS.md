# Decision notes: KJNodes and VideoHelperSuite help "?" patches

Two upstream patch files for third-party ComfyUI custom-node packs. They are prepared as `git format-patch` files and are not sent anywhere yet.

- `comfyui-kjnodes/upstream.patch`, against kijai/ComfyUI-KJNodes main 7e3db9e.
- `vhs.patch` for Kosinkadink/ComfyUI-VideoHelperSuite main 775ae69 (two commits: docs, then the title button; only one of the 37 generated docs files is included, VHS_LoadVideo.md).

## Requirement
Each pack shows a "?" in the node's title bar. Clicking it opens the pack's own help popup for that node.
- **Nodes 2.0** (Vue-rendered nodes) never calls `onDrawForeground`, so the drawn "?" was invisible there.
- **KJNodes** worked around this by injecting a `<span>` into the frontend's private Vue header markup, using a document-wide MutationObserver. The node's resize handle then covered that span.

## Mechanism (the official one)
The official mechanism is `node.addTitleButton({name, text, label, iconClass, fontSize, xOffset})` plus `node.onTitleButtonClick(button, canvas)`.
- **Classic canvas:** litegraph has drawn `text` there and dispatched clicks since frontend 1.25.
- **Nodes 2.0:** frontend PR Comfy-Org/ComfyUI_frontend#24644 (Alex Brown, ready for review) renders a button with `iconClass` in the Vue header, above the resize handle. Its `label` is the accessible name and tooltip.
- Alex filed kijai/ComfyUI-KJNodes#802 and Kosinkadink/ComfyUI-VideoHelperSuite#757, asking the packs to make exactly this switch.

## Choices
- **Icon:** `iconClass: 'icon-[lucide--circle-help]'`, because the frontend already ships that icon's CSS. Packs can't add Tailwind icon classes.
- **Classic placement:** `fontSize`/`xOffset` keep the classic "?" about where each pack drew it before, at a readable size. Litegraph draws title buttons flush to the right edge, at the width of their text. Nodes 2.0 ignores both options.
- **KJNodes button:** the button is added in the extension's `nodeCreated(node)` hook, for node types whose description is in `nodeDescriptions`. That hook runs after the node's own `onNodeCreated`, so it is immune to other KJNodes files that replace `nodeType.prototype.onNodeCreated` without chaining (jsnodes.js, screencap_stream.js). `onTitleButtonClick` and `onRemoved` stay chained on the prototype; no other KJNodes file defines them. `onTitleButtonClick` calls the previous handler first, which is the base event dispatch.
- **KJNodes positioning:** one popup path for both renderers, from a single chained `app.canvas.onDrawForeground`.
  - It runs on every canvas redraw, including on Nodes 2.0, and positions every open popup from `node.pos`/`node.size` through `app.canvas.ds.convertCanvasToOffset`. That's the canvas transform, which Vue nodes share. VHS positions its help panel the same way.
  - Opening a popup calls `app.canvas.setDirty(true)`, so it is placed at once. There is no requestAnimationFrame loop.
  - A popup is hidden while its node is collapsed, or while its node is not in the graph the canvas shows (subgraph navigation).
  - The popup no longer scales with canvas zoom on classic, matching the old Vue behaviour. The `scaleResize` option became unused and was removed, and `createDocPopup` returns only the popup element.
- **KJNodes state:** popups are kept in a Map keyed by node. `node._kjHelpDescription` and the MutationObserver injection are removed.
- **Older frontends:** `addTitleButton?.(...)`. A frontend without it shows no "?" instead of failing node creation.
- **VHS:** keeps its existing floating help panel and its canvas-level `app.canvas.onDrawForeground` positioning. That is a canvas hook, not a node hook, and it still runs on Nodes 2.0, where the test shows the panel in the viewport. Only the drawn "?" and its `onMouseDown` hit test are replaced.
  - `chainCallback` is VHS's own helper, used throughout the file.
  - The base `LGraphNode.prototype.onTitleButtonClick` dispatches a canvas event and is called first by `chainCallback`. That's harmless.
  - The click handler calls `app.canvas.setDirty(true)`, so the panel is placed or hidden at once.
- **VHS docs commit:** `web/docs/<Node>.md` is generated from the existing `documentation.py` data. The frontend's native node help reads that path.
  - `documentation.py` gains only `as_markdown()` and its helper.
  - `scripts/generate_docs.py` does the I/O. It imports `videohelpersuite.documentation` from the repo root; there is no `videohelpersuite/__init__.py`, so the pack's root `__init__` doesn't run. It writes LF files, deletes files for removed nodes, and `--check` fails when `web/docs` is stale.
  - Regenerating with the refactored generator reproduced the round-1 files byte for byte.
- **Version dependence:** on a Nodes 2.0 frontend without #24644, the help "?" is not shown at all.
  - KJNodes' header-injection fallback is intentionally removed, per the brief: "removes the MutationObserver header injection".
  - Recorded in UPSTREAM.md: these patches should ship only once a frontend release with #24644 is the minimum.

## Evidence
- **Frontend:** built from #24644 head d1d5d5b.
- **Round 2:** re-run after the round-1 fixes. The results are the same; the only failures are VHS preview drag (NC-06, a separate row) and the original KJNodes Nodes 2.0 test's private locator.
- **Patched packs:** the local spec passes on both renderers (popup visible, toggles closed). The original acceptance specs pass on classic for both packs and on Nodes 2.0 for VHS.
  - The original KJNodes Nodes 2.0 spec locates the private `.kj-help-btn`. It has to locate the header button by role/name "Show help" instead; that is reported to the suite owner.
- **Pristine packs (negative control):** the Nodes 2.0 help checks fail on the same build.
