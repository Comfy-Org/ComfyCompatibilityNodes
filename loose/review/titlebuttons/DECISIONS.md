# Decision notes: KJNodes and VideoHelperSuite help "?" patches

Two upstream patch files for third-party ComfyUI custom-node packs. They are prepared as `git format-patch` files and are not sent anywhere yet.

- `comfyui-kjnodes/upstream.patch`, against kijai/ComfyUI-KJNodes main 7e3db9e.
- `comfyui-videohelpersuite/upstream.patch`, against Kosinkadink/ComfyUI-VideoHelperSuite main 775ae69. It has two commits: docs, then the title button.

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
- **KJNodes positioning:** one popup path for both renderers.
  - The popup's screen position is computed from `node.pos`/`node.size` through `app.canvas.ds.convertCanvasToOffset`. That's the canvas transform, which Vue nodes share. It is re-run each animation frame while the popup is open.
  - The old Vue path already ran this requestAnimationFrame loop. It read `[data-node-id]` DOM rects; the old classic path positioned the popup from `onDrawForeground`.
  - The popup no longer scales with canvas zoom on classic, matching the old Vue behaviour. The `scaleResize` option became unused and was removed.
- **KJNodes state:** popups are kept in a Map keyed by node. The `nodeDescriptions` map, the `nodeCreated` hook and `node._kjHelpDescription` are removed; the description is captured when `addDocumentation` registers the node type.
- **VHS:** keeps its existing floating help panel and its canvas-level `app.canvas.onDrawForeground` positioning. That is a canvas hook, not a node hook, and it still runs on Nodes 2.0, where the test shows the panel in the viewport. Only the drawn "?" and its `onMouseDown` hit test are replaced.
  - `chainCallback` is VHS's own helper, used throughout the file.
  - The base `LGraphNode.prototype.onTitleButtonClick` dispatches a canvas event and is called first by `chainCallback`. That's harmless.
- **VHS docs commit:** `web/docs/<Node>.md` is generated from the existing `documentation.py` data by `scripts/generate_docs.py`. The frontend's native node help reads that path.
- **Version dependence:** on a Nodes 2.0 frontend without #24644, the help "?" is not shown at all.
  - KJNodes' header-injection fallback is intentionally removed, per the brief: "removes the MutationObserver header injection".
  - Recorded in UPSTREAM.md: these patches should ship only once a frontend release with #24644 is the minimum.

## Evidence
- **Frontend:** built from #24644 head d1d5d5b.
- **Patched packs:** the local spec passes on both renderers (popup visible, toggles closed). The original acceptance specs pass on classic for both packs and on Nodes 2.0 for VHS.
  - The original KJNodes Nodes 2.0 spec locates the private `.kj-help-btn`. It has to locate the header button by role/name "Show help" instead; that is reported to the suite owner.
- **Pristine packs (negative control):** the Nodes 2.0 help checks fail on the same build.
