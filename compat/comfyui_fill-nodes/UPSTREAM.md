# ComfyUI_Fill-Nodes: upstream fix

Base commit: a32f9b6a5a55528731d9e6c38a2fd2ce89cb2819 (version 2.32.0). It is both the upstream default branch head and the acceptance pin. State: prepared.

## What breaks on Nodes 2.0
Nodes 2.0 never calls a node's `onDrawBackground`, `onMouseDown`, `onMouseMove` or `onMouseUp`, and `widget.last_y` is not the widget's row position (NC-01, NC-02, NC-08).

- **FL_GradGenerator**: the gradient bar, the stop markers and the RGB editor are drawn in `onDrawBackground` and edited through node mouse callbacks. On Nodes 2.0 the editor is blank and clicks do nothing.
- **FL_SaveImages**: the folder tree is drawn in `onDrawBackground` and picked with `onMouseDown`. On Nodes 2.0 the tree is missing, so "Remove Selected Folder" works blind.
- **FL_ImageAdjuster**: the Python node sends the adjusted image as a base64 `fl_image_adjuster` event, and the JS paints it in `onDrawBackground` below `lastWidget.last_y`. On Nodes 2.0 no preview is shown.
- **FL_BulletHellGame**: the game field is drawn in `onDrawBackground`, the ship follows the hovering pointer through `onMouseMove`, and `onMouseDown` fires. On Nodes 2.0 the field is blank and the ship can't be steered.
- **FL_TetrisGame**: the board is drawn in `onDrawBackground` from an offscreen canvas. On Nodes 2.0 it is blank, although its arrow keys, read from a `document` listener, still move the unseen piece.

## What the author should change
The patch is `upstream.patch`:

- `GradientImageGenerator.js`: the editor becomes one custom widget (`node.addCustomWidget` with `draw`, `mouse` and `computeSize`, the idiom `FL_ColorPicker.js` already uses). It keeps the existing drawing and hit-testing code, measured from the position and width the widget was last drawn at instead of the node's. `mouse` handles a primary-button `pointerdown` (pick or add a stop, or grab a slider), `pointermove` (drag), and `pointerup`, `pointercancel` or a move with no button held (drop). It clamps a click in the margin to the bar. Each press first ends any drag whose release was missed, and a click on the bottom edge of the slider area no longer writes a fourth colour channel. It also fixes an existing bug: on load the saved `gradient_colors` value was kept, but the editor showed the default stops, and the first edit discarded the saved stops. On create and in `onConfigure` the editor now reads the widget with one rule: positions are clamped to 0..1, channels are rounded and clamped to 0..255, extra channels are dropped and the stops are sorted. The repaired value is written back. The default stops are used, and written back, only when the value is not JSON, not an array, or has fewer than 2 usable stops. When the text is edited, the editor follows it only once it parses and never writes back, so a half-typed value is kept. A new node is at least as tall as its widgets.
- `FL_SaveImages.js`: the folder tree becomes one custom widget whose `computeSize` height grows with the folder count. A click selects the folder row under it. Only a primary-button press selects. It also reloads the saved structure in `onConfigure`, so a loaded workflow shows its folders and "Add Subfolder" no longer drops them. A malformed `folder_structure` is repaired rather than rejected: entries with a string `name` are kept, a missing `children` becomes `[]`, anything else is dropped, and the repaired value is written back, so the Python node, which reads `folder['children']`, gets a valid structure. The node grows to fit its folders and shrinks back to fit after a removal, unless its height was changed by hand, so a widened or user-resized node keeps its size. `folder_structure` stays hidden with `widget.hidden = true`, as it already is at the base commit. The compat node hides it the same way, so the raw JSON is not shown on either renderer.
- `FL_ImageAdjuster.py`: the node returns `{"ui": {"images": ...}, "result": ...}` from core `PreviewImage().save_images`, so ComfyUI shows the adjusted image as a standard node preview on both renderers. The base64 event and `prepare_image_for_display` are gone.
- `FL_ImageAdjuster.js`: the hand-drawn preview, the event listener and the `converted-widget` hack are removed. The original inputs are hidden with `widget.hidden = true`, which needs ComfyUI frontend v1.3.31 (litegraph 0.8.14, November 2024) or later. The slider widgets and the Reset button stay.
- `web/nodes/games/canvas_game.js` (new): `addCanvasGame(node, game)` puts a game in one custom widget (`draw`, `mouse` and `computeLayoutSize`) that fills the node below the Reset button, inset by the game's padding. The field is measured from where the widget was last drawn. While the node is in a graph (from `onAdded` to `onRemoved`), one `requestAnimationFrame` loop steps the game 60 times a second, and the game's `keydown` handler, if it has one, listens on `document`. A frame asks for a canvas redraw only if the field was drawn since the previous frame, so an offscreen or collapsed game does not redraw the canvas. A primary-button `pointerdown` on the widget makes it the active game. Only the game pressed last gets keys, only while its graph is the one shown on the canvas, and removing it leaves no game active. The press dispatches a `fill-nodes-canvas-game-activate` event on `document` that every running game listens for, so the copy of `canvas_game.js` in this compat folder and the pack's own copy share one active game. Keys typed into an `input`, `textarea`, `select` or contenteditable element are ignored, and so is a key another handler already prevented. A key the game's handler acts on is prevented. A primary-button `pointerdown` inside the field also starts a hold, `pointermove` with a button held drags, and `pointerup`, `pointercancel` or a move with no button held ends it. Both games use it.
- `FL_BulletHell.js`: Bullet Hell becomes hold-to-steer. The ship follows the pointer while the primary button is held, and each press fires a shot, or restarts the game after Game Over. It used to follow the hovering pointer, but pointer moves without a press never reach `widget.mouse` on either renderer, so hover steering can't work in a widget. Its `setInterval` loop, which kept running after the node was removed, and the `requestAnimationFrame` call in each draw are gone. The game restarts when its field changes size, as it did on every node resize.
- `FL_TetrisGame.js`: the board is drawn in the widget, directly instead of from an offscreen canvas. Its arrow keys stay a `document` `keydown` listener, now added when the node joins a graph and removed in `onRemoved`. Click the board to play: the arrow keys move the piece only on the Tetris node whose board was pressed last, while its graph is shown, and each arrow key it acts on is prevented. Before, every arrow keydown on the page moved every Tetris node's piece, including arrows typed into a text field. The piece still falls without a click. Its `requestAnimationFrame` loop, which kept running after the node was removed, is gone.

Bonus fix: the games' loops and listeners no longer leak after the node is removed. Bullet Hell's `setInterval` and Tetris's `requestAnimationFrame` loop kept running, and Tetris attached its `keydown` listener on creation, whether or not the node ever joined a graph.

Every canvas widget has `serialize: false`, so saved `widgets_values` keep their shape. On Nodes 2.0 the frontend renders them in its legacy-widget canvas, which forwards `pointerdown`, drag `pointermove` and `pointerup` to `widget.mouse`. On Nodes 2.0 the games move only with ComfyUI frontend v1.61.1 or later, which redraws legacy canvas widgets on every canvas frame; on earlier versions the field is drawn once and does not move.

Classic layout changes: the gradient editor now sits directly below the "-" button, 28 px higher than before, and is a fixed 180 px tall instead of stretching to the node's bottom edge. The folder panel ends at the last folder row instead of the node's bottom edge. Each game's field starts below the Reset button instead of being painted under it: on a 600x400 Bullet Hell node its top moves from y 53 to y 49, and on a 290x450 Tetris node from y 40 to y 36.

FL_ImageAdjuster's fix is in Python: with the patch, core renders the preview. Until the pack takes it, `FL_ImageAdjuster (Compat)` covers users on the pinned pack. A stand-in can't change what the original returns, so it keeps the pack's base64 `fl_image_adjuster` event. That event names no node, so a stand-in shows the image only if it is the node the frontend reports as executing (`app.runningNodeId`, read when the event arrives). The stand-in:
- shows the image in a DOM widget;
- hides the original inputs with `widget.hidden = true`;
- keeps the five sliders and Reset with `serialize: false`, so `widgets_values` keep the original's shape;
- listens only while it is in a graph.

`FL_BulletHellGame (Compat)` and `FL_TetrisGame (Compat)` run the games of the patched files, with the same `canvas_game.js` copied into `web/comfyui_fill-nodes/`. Both Python nodes are no-ops, so the stand-ins only change what the node shows and how it is played. Tetris's `keydown` listener on `document` lives only while the stand-in is in a graph, and acts only on arrow keys for the stand-in whose board was clicked last, while its graph is shown.

## Evidence
Frontend main d1983d5710 production build, Playwright project `nodes2-acceptance-packs`.

Evidence for FL_BulletHellGame and FL_TetrisGame (10 Dec), taken before the fixes to key handling, the shared active game and redrawing, with this folder at `40a715c` and the upstream clone at `48422fe`; it is to be rerun at the current head. Integration build 10 (frontend `c149bb3be1`), production build, Playwright project `nodes2-acceptance-packs`, one worker, no retries. The games rows of `compat.fillNodes.spec.ts` run on both renderers, and the `packs.fillNodes.spec.ts` rows `Bullet Hell draws` and `Tetris draws` run on the originals. The other tables in this section predate the games' patch.

| Setup | Rows | Result |
|---|---|---|
| Stand-ins: pinned pack `a32f9b6` + this folder at `40a715c` | 18 games rows, 3 repeats | 54/54 pass |
| Patched original: pinned pack + `upstream.patch` (the same tree as upstream clone `48422fe`) | 22 rows, 3 repeats | 66/66 pass |
| Red control: pinned pack `a32f9b6`, unpatched | 22 rows, 1 repeat | 16 fail, 6 pass: all 9 Nodes 2.0 games rows and both Nodes 2.0 draw rows fail; on classic, Bullet Hell steering and the four Tetris key rows fail |

- `compat.fillNodes.spec.ts` (local, 27 checks) measures the editor and the folder tree at the widget's position after one redraw. It runs on the compat types, or on the original types with `FILL_ORIGINAL_TYPES=1`. The slider and drag checks use the real mouse. Pointer moves without a press never reach `widget.mouse` on either renderer, so the release, cancel and button checks call the editor's `mouse` directly with the event's type, `button` and `buttons`, after drawing it at a known origin on a scratch canvas. Its checks:
  - the gradient draws its stops;
  - a click adds a stop and a drag moves it;
  - a press at the left end of the Green slider dragged to the right end takes green from about 0 to 255, keeps 3 channels, and the slider outline goes on release;
  - a drag released outside the editor, at another x, ends;
  - a press on the colour swatch ends an unreleased stop drag;
  - a click on the bottom edge of the slider area keeps 3 channels per stop, and a press 1 px above it edits Blue;
  - a `pointercancel` ends a drag, a move with no button held ends a drag, and a right-button press adds no stop and is left to the canvas;
  - a click in the margin clamps to the bar and the gradient keeps drawing;
  - a saved gradient survives a reload, with 7 `widgets_values` and the value in the `gradient_colors` slot;
  - one check per repair rule: clamp, rounding, extra channels, sort, fewer than 2 stops, invalid JSON, a value that is not an array (`{}`), and a mixed list whose 2 usable stops are kept;
  - a saved stop at `pos` 1.04 is drawn after a reload, and the next edit keeps it at 1;
  - a value typed one character at a time ends as typed and is drawn, and a half-typed value is kept and leaves the editor as it was;
  - opening a saved workflow writes the compact values back and does not mark it modified, and one bar click then does;
  - a folder row is picked and removed, the tree grows by a row per folder, and on Nodes 2.0 `base_directory` is shown and `folder_structure` is not;
  - after 3 folders are added and removed, the node is back to its empty height;
  - folders saved in a workflow show after a reload and survive an "Add Subfolder";
  - a widened Save Images node keeps its size after a reload;
  - a malformed `folder_structure` loads, shows its repaired rows, and survives an "Add Subfolder".
- `packs.fillNodes.spec.ts` (updated, 7 checks) samples and clicks the gradient and the folder tree at their widgets when the node has them, and at the pack's painted position otherwise. One Image Adjuster check confirms that the original inputs are hidden (on Nodes 2.0 they are not shown, and on classic showing them makes the node taller). The other runs LoadImage with a red image into FL_ImageAdjuster with hue 85, and counts the green preview pixels, which are absent before the run.

| Setup | Spec | Classic | Nodes 2.0 |
|---|---|---|---|
| Pinned original + compat pack | `compat.fillNodes.spec.ts`, compat types | 27/27 pass | 27/27 pass |
| Patched HEAD, no compat pack | `compat.fillNodes.spec.ts`, original types | 27/27 pass | 27/27 pass |
| Unpatched HEAD, no compat pack | `compat.fillNodes.spec.ts`, original types | 3/27 pass | 2/27 pass |
| Patched HEAD, no compat pack | `packs.fillNodes.spec.ts` | 7/7 pass | 5/7 pass |
| Unpatched HEAD, no compat pack | `packs.fillNodes.spec.ts` | 6/7 pass | 0/7 pass |

The Image Adjuster stand-in was tested with the pinned original and this compat pack on integration build 7 `8a9efec6bb`. The rows are the Image Adjuster rows of `packs.fillNodes.spec.ts` plus three stand-in rows:
- the preview goes to the adjuster that made it (two stand-ins, hue 85 and hue 0);
- preview listeners live only while an adjuster is in the graph;
- the Hue slider sets the hidden `hue` input, and Reset clears every input.

| Frontend | Stand-in | Classic | Nodes 2.0 |
|---|---|---|---|
| Build 7 + frontend `benjcooley/running-node-id-current` | as shipped | 5/5 pass, 15/15 over 3 repeats | 5/5 pass, 15/15 over 3 repeats |
| Build 7 + frontend `benjcooley/running-node-id-current` | without the `app.runningNodeId` check | the two-adjuster row fails | the two-adjuster row fails |
| Build 7 | as shipped | 4/5 pass: the two-adjuster row fails | 3/5 pass: both preview rows fail |

On build 7, the execution store applies `progress_state` once per animation frame. So `app.runningNodeId` can still name the previous node when the pack's event arrives. The frontend branch makes `app.runningNodeId` apply a pending `progress_state` before it reads.

Notes:
- The two patched-HEAD failures on Nodes 2.0 were Bullet Hell and Tetris, measured before the games were patched.
- Unpatched HEAD passes the shrink and widened-size checks on both renderers and the preview check on classic. It has no editor or folder-tree widget, its drag does not move the stop, it shows the default stops after a reload, it rejects the repaired values, and it does not write the compact value back on open.
- On classic, unpatched HEAD fails the Image Adjuster height check: its `converted-widget` hack zeroes the inputs' size instead of hiding them. On Nodes 2.0 that hack does not hide them at all.
- Each new or changed check was seen failing with only its fix removed:
  - the slider drag and the bottom-edge check, with the slider hit shifted down a row;
  - the 1 px press, with the slider bound ending at the drawn Blue bar;
  - the shrink check, with the node only growing;
  - the `pointercancel`, buttonless-move and right-button checks, each with only its clause removed;
  - the slider outline and the outside-release checks, with the release a no-op;
  - the `{}` and mixed repair cases, without the array check and the usable-stop filter;
  - the compact write-back on open, without the write-back in `loadFromWidget`;
  - the stale-drag check, with the press reset removed;
  - the rounding case, without `Math.round`;
  - the reload check, without the `onConfigure` reload;
  - the malformed check, with the reject-all rule;
  - the half-typed check, with the edit callback writing back;
  - the classic Image Adjuster height check, with `widget.hidden = true` removed.
- Opening a saved workflow does not mark it modified even when the load rewrites a value, because the change tracker takes its initial state after the nodes are configured.
- On Nodes 2.0 the left 12 px of each widget row is covered by the widget's input-slot column, so the margin check clicks the right margin.
