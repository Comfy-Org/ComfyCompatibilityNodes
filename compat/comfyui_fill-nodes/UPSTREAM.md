# ComfyUI_Fill-Nodes: upstream fix

Base commit: a32f9b6a5a55528731d9e6c38a2fd2ce89cb2819 (version 2.32.0). It is both the upstream default branch head and the acceptance pin. State: prepared.

## What breaks on Nodes 2.0
Nodes 2.0 never calls a node's `onDrawBackground`, `onMouseDown`, `onMouseMove` or `onMouseUp`, and `widget.last_y` is not the widget's row position (NC-01, NC-02, NC-08).

- **FL_GradGenerator**: the gradient bar, the stop markers and the RGB editor are drawn in `onDrawBackground` and edited through node mouse callbacks. On Nodes 2.0 the editor is blank and clicks do nothing.
- **FL_SaveImages**: the folder tree is drawn in `onDrawBackground` and picked with `onMouseDown`. On Nodes 2.0 the tree is missing, so "Remove Selected Folder" works blind.
- **FL_ImageAdjuster**: the Python node sends the adjusted image as a base64 `fl_image_adjuster` event, and the JS paints it in `onDrawBackground` below `lastWidget.last_y`. On Nodes 2.0 no preview is shown.

## What the author should change
The patch is `upstream.patch`:

- `GradientImageGenerator.js`: the editor becomes one custom widget (`node.addCustomWidget` with `draw`, `mouse` and `computeSize`, the idiom `FL_ColorPicker.js` already uses). It keeps the existing drawing and hit-testing code, measured from the widget's `y` and drawn width instead of the node's. `mouse` handles `pointerdown` (pick or add a stop, or grab a slider), `pointermove` (drag) and `pointerup` (drop). It also fixes an existing bug: the saved `gradient_colors` were overwritten with the defaults when a workflow loaded. The defaults are now written only when the value is not a valid gradient, and the editor reloads from the widget in `onConfigure` and when the text is edited.
- `FL_SaveImages.js`: the folder tree becomes one custom widget whose `computeSize` height grows with the folder count. A click selects the folder row under it. It also reloads the saved structure in `onConfigure`, so a loaded workflow shows its folders and "Add Subfolder" no longer drops them.
- `FL_ImageAdjuster.py`: the node returns `{"ui": {"images": ...}, "result": ...}` from core `PreviewImage().save_images`, so ComfyUI shows the adjusted image as a standard node preview on both renderers. The base64 event and `prepare_image_for_display` are gone.
- `FL_ImageAdjuster.js`: the hand-drawn preview, the event listener and the `converted-widget` hack are removed. The original inputs are hidden with `widget.hidden = true`. The slider widgets and the Reset button stay.

Both canvas widgets have `serialize: false`, so saved `widgets_values` are unchanged. On Nodes 2.0 the frontend renders them in its legacy-widget canvas, which forwards `pointerdown`, drag `pointermove` and `pointerup` to `widget.mouse`.

Classic layout changes: the gradient editor now sits directly below the "-" button, 28 px higher than before, and is a fixed 180 px tall instead of stretching to the node's bottom edge. The folder panel ends at the last folder row instead of the node's bottom edge.

FL_ImageAdjuster needs no compat node: its fix is in Python, and core renders the preview.

FL_BulletHellGame and FL_TetrisGame have the same draw-hook problem. They are recorded as SKIP (games with no-op Python nodes), so the patch leaves them out.

## Evidence
Frontend main d1983d5710 production build, Playwright project `nodes2-acceptance-packs`. "Preview" is the local `compat.fillNodes.spec.ts` check that runs LoadImage into FL_ImageAdjuster and looks for the red preview.

| Setup | Spec | Classic | Nodes 2.0 |
|---|---|---|---|
| Pinned original + compat pack | `compat.fillNodes.spec.ts`, compat nodes | 4/4 pass | 4/4 pass |
| Patched HEAD, no compat pack | `packs.fillNodes.spec.ts` | 5/7 pass | 3/7 pass |
| Patched HEAD, no compat pack | Preview | pass | pass |
| Unpatched HEAD, no compat pack | `packs.fillNodes.spec.ts` | 7/7 pass | 0/7 pass |
| Unpatched HEAD, no compat pack | Preview | pass | fail |

Patched HEAD failures, none of them a regression:
- Bullet Hell and Tetris on Nodes 2.0: SKIP, not patched.
- "Image Adjuster draws the adjusted image it receives" on both renderers: it dispatches the removed `fl_image_adjuster` event. The Preview check replaces it.
- "Gradient Image Generator draws its gradient preview" on classic samples the bar at the old node-local y of 222. The bar now starts at 194, so the sample catches 12 of its 40 rows. The compat spec samples at the widget's position and passes.
- "adds a stop on click" on Nodes 2.0 clicks at classic node-local x. The legacy-widget row is inset 3 px, so the stop lands at 0.24 instead of 0.25. The compat spec clicks relative to the widget canvas and passes.
