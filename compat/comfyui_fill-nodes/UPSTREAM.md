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
Frontend main d1983d5710 production build, Playwright project `nodes2-acceptance-packs`.

- `compat.fillNodes.spec.ts` (local) measures the editor and the folder tree at the widget's position. It runs on the compat types, or on the original types with `FILL_ORIGINAL_TYPES=1`. It checks: the gradient draws; click adds a stop, drag moves it and release drops it; a saved gradient survives a reload with `widgets_values` unchanged; a folder row is picked and removed and the tree resizes.
- `packs.fillNodes.spec.ts` (updated) samples and clicks the gradient at the editor widget when the node has one, and at the pack's painted position otherwise. Its Image Adjuster check runs LoadImage into FL_ImageAdjuster and looks for the red preview.

| Setup | Spec | Classic | Nodes 2.0 |
|---|---|---|---|
| Pinned original + compat pack | `compat.fillNodes.spec.ts`, compat types | 4/4 pass | 4/4 pass |
| Patched HEAD, no compat pack | `compat.fillNodes.spec.ts`, original types | 4/4 pass | 4/4 pass |
| Unpatched HEAD, no compat pack | `compat.fillNodes.spec.ts`, original types | 1/4 pass | 0/4 pass |
| Patched HEAD, no compat pack | `packs.fillNodes.spec.ts` | 7/7 pass | 5/7 pass |
| Unpatched HEAD, no compat pack | `packs.fillNodes.spec.ts` | 7/7 pass | 0/7 pass |

Notes:
- The two patched-HEAD failures on Nodes 2.0 are Bullet Hell and Tetris, which are SKIPs and are not patched.
- Unpatched HEAD on classic fails three widget checks for real reasons: the original drops the saved gradient on load, its drag does not move the stop, and it has no folder-tree widget to measure.
- Before the pack spec was updated, patched HEAD gave 5/7 on classic and 3/7 on Nodes 2.0. The gradient preview check sampled the old y of 222, and the bar now starts at 194. The Nodes 2.0 click used classic x, and the widget row is inset 3 px, so the stop landed at 0.24. The Image Adjuster check dispatched the removed `fl_image_adjuster` event.
