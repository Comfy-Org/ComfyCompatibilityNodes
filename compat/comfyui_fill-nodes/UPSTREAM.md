# ComfyUI_Fill-Nodes: upstream fix

Base commit: a32f9b6a5a55528731d9e6c38a2fd2ce89cb2819 (version 2.32.0). It is both the upstream default branch head and the acceptance pin. State: prepared.

## What breaks on Nodes 2.0
Nodes 2.0 never calls a node's `onDrawBackground`, `onMouseDown`, `onMouseMove` or `onMouseUp`, and `widget.last_y` is not the widget's row position (NC-01, NC-02, NC-08).

- **FL_GradGenerator**: the gradient bar, the stop markers and the RGB editor are drawn in `onDrawBackground` and edited through node mouse callbacks. On Nodes 2.0 the editor is blank and clicks do nothing.
- **FL_SaveImages**: the folder tree is drawn in `onDrawBackground` and picked with `onMouseDown`. On Nodes 2.0 the tree is missing, so "Remove Selected Folder" works blind.
- **FL_ImageAdjuster**: the adjusted preview is drawn in `onDrawBackground` below `lastWidget.last_y`. On Nodes 2.0 no preview is shown.

## What the author should change
Draw each control in a DOM widget (`node.addDOMWidget`) that handles its own pointer events. The frontend then places it on both the classic canvas and Nodes 2.0. The patch is `upstream.patch`:

- `GradientImageGenerator.js`: the editor becomes a `<canvas>` DOM widget (`getMinHeight: 200`) using pointer events with pointer capture, so a release ends a drag on both renderers. It also fixes an existing bug: the saved `gradient_colors` were overwritten with the defaults when a workflow loaded. The editor now reloads from the widget in `onConfigure` and when the text is edited.
- `FL_SaveImages.js`: the tree becomes a `<div>` DOM widget with one row per folder. Clicking a row selects it. It also reloads the saved structure in `onConfigure`.
- `FL_ImageAdjuster.js`: the preview becomes an `<img>` DOM widget. The original inputs are hidden with `widget.hidden = true`, and the `fl_image_adjuster` listener is removed when the node is removed.

All new DOM widgets have `serialize = false`, so saved `widgets_values` are unchanged.

FL_BulletHellGame and FL_TetrisGame have the same draw-hook problem. They are recorded as SKIP (games with no-op Python nodes), so the patch leaves them out.

## Evidence
Frontend main d1983d5710, both renderers:

| Setup | Result |
|---|---|
| Unpatched original + compat nodes (`compat.fillNodes.spec.ts`) | 10/10 pass |
| Patched original, no compat pack (`packs.fillnodes.spec.ts`) | Gradient preview, Image Adjuster and Save Images pass. The gradient stop-click check lands 1% off because it clicks at classic coordinates; it passes when it clicks relative to `.fl-gradient-editor`. |
| Unpatched original, no compat pack | Gradient, Image Adjuster and Save Images checks fail on Nodes 2.0 |
