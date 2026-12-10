# deno-custom-nodes: upstream fix

Base commit: e5b4fe12eddd114164b74e1898f6d7150ee34762 (version 0.7.129), the acceptance pin. State: prepared.

## What breaks
**(Deno) Resize Box** (`DenoResolutionSetup`): in Preset Ratio and Keep Input Ratio modes the node hides `width` and `height` by setting their type to `converted-widget` and their `computeSize` to `[0, -4]`, without setting `hidden`. The classic canvas collapses those rows. Nodes 2.0 treats a widget as hidden only through `hidden`, so it still gives each one a socket row, and the node is about 50 px taller than on the classic canvas, with two empty rows between `megapixels` and `divisible_by`.

**LTX Sequencer** (`DenoLTXSequencer`): a new node is created at the height of all its widgets, including the 200 dynamic frame, second and strength widgets (3864 px). Its own fit, `fitSequencerVisibleSize`, returns early on Nodes 2.0, on the assumption that the app shrinks the node. The app keeps an explicit size on both renderers: a KSampler set to 3864 px keeps that height on the classic canvas and on Nodes 2.0 after its widgets are removed without `setSize`. So the node stays 3864 px tall on Nodes 2.0, against 375 px on the classic canvas.

**Multi Image Loader → LTX Sequencer count** (`DenoMultiImageLoader`): the loader refreshes its state from its widgets (`syncLoaderStateFromWidget`: the cards, `_denoImageCount` and the push to connected Sequencers) only from `onDrawBackground` and two timers at creation. Nodes 2.0 never calls `onDrawBackground` for a node, so when `image_paths` or `disabled_image_paths` changes outside the card UI (a programmatic change, an extension, a store write), the cards and the Sequencer's `num_images` stay stale. A card click works, because it calls `setDisabledPaths` directly. Undo, paste and load recreate the node, and the loader's two creation timers (50 and 250 ms) re-sync it then, so those work but only through those timers.

## What the author should change
Resize Box: set `widget.hidden = true` whenever `toggleWidget` hides a widget, and restore the previous value when it shows it again. Before this change, only the crop widgets, which use the hard hide, set `hidden`. The type and `computeSize` changes stay as they were, so the classic canvas is unchanged.

LTX Sequencer: on Nodes 2.0, `fitSequencerVisibleSize` shrinks the node to `computeSize()` height unless the user has resized it, using the existing auto-sizing flag so the shrink doesn't count as a manual resize. It still never grows the node.

Multi Image Loader and LTX Sequencer, with no new timers:
- The Sequencer derives the count on read. `readUpstreamImageCount` counts the loader's enabled images from its widgets (`image_paths` minus `disabled_image_paths`, one path per line, as the loader parses them) before it falls back to `_denoImageCount`. The Sequencer's existing 800 ms poll and its connection-change reads then always see the current count, whether or not the loader was drawn.
- The loader syncs its cards (and its push to connected Sequencers) from the widgets' own change paths, not only from drawing:
  - `onConfigure` calls `syncLoaderStateFromWidget`. Undo (the frontend's change tracker calls `loadGraphData`, then `graph.configure`), paste and workflow load all create the node, restore each widget through its `value` setter in `LGraphNode.configure`, and then call `onConfigure`.
  - `image_paths` and `disabled_image_paths` each get an own `value` property that delegates to the inherited accessor and calls `syncLoaderStateFromWidget` after a set, so a programmatic `widget.value =` updates the cards at once on both renderers. `syncLoaderStateFromWidget` writes only its own `rendered…Value` copies, never a widget, so it can't recurse. A widget without an inherited accessor is left alone.
  - User edits already go through `setPaths`/`setDisabledPaths`, which sync directly.
- The `onDrawBackground` hook and the two creation timers stay, so the classic canvas is unchanged.

All three are in `upstream.patch` (`web/js/deno_res_helper.js` and `web/js/deno_extra_nodes.js`). Red/green evidence for the loader sync: `probe.denoSync.spec.ts` (DIRK4), pending.

## Stand-ins
Until the author ships the patch, `DenoResolutionSetup (Compat)` and `DenoLTXSequencer (Compat)` carry the same fixes. Their frontend code is in `web/comfyui-deno-custom-nodes/`, copied from the pinned pack under its GPL-3.0 licence (`LICENSE` there; each file says what changed):
- `resolution_setup.js`: all of `deno_res_helper.js` except three unused functions, two unused constants and the test hook. It is registered for the stand-in only and sets `widget.hidden` as the patch does. A crop or anchor drag no longer listens for `mouseup` and `blur` on `window`. It holds pointer capture on the canvas and ends on `lostpointercapture`, which fires on release, on blur and when the app takes the pointer back.
- `ltx_sequencer.js`: only the Sequencer's code from `deno_extra_nodes.js`, about 2,200 of its 4,850 lines: no loader, H3 reference loader or LTX preset loader code, no imports of the pack's other modules, and no test hook. It has the patch's Nodes 2.0 fit. Its peer scan, which clones state and syncs strengths and counts between Sequencers, treats both `DenoLTXSequencer` and `DenoLTXSequencer (Compat)` as peers but only sets up its own type. It keeps its own registry instead of the pack's `window.__denoLtxSequencerNodes`.
- The loader count reaches a stand-in Sequencer without drawing. Like the patch, the stand-in derives the count on read from the loader's widgets before it falls back to `_denoImageCount`. So an undo, a paste or a programmatic change on the original loader reaches the stand-in, even unpatched.
- Timers: the stand-ins add none. Every `setTimeout`, `setInterval`, `requestAnimationFrame` and `queueMicrotask` in them is a line copied unchanged from the pinned pack: the Sequencer's 800 ms poll (`__denoCountPoll`), its 0/50/140/320 ms reads after a connection change, its creation and configure-settle timers, and Resize Box's two microtasks. The 800 ms poll stays as inherited pack behaviour. It is how the stand-in notices a loader change at all, because an original loader never pushes to a stand-in (below).

One-way limit: the original Multi Image Loader pushes its count only to nodes whose class is `DenoLTXSequencer` (`notifyConnectedSequencers`), so it never pushes to a stand-in. A stand-in learns the count only through the pack's own 800 ms poll and its connection-change reads (at most 800 ms late). The patch doesn't change that, because the push still names the original class.

The Python side is the usual delegate: schema and execution come from the original classes, so a swap keeps every link and widget value.

## Evidence
Integration frontend build 4 (`7720e37aed`), pack at the pin with `upstream.patch` applied:
- `packs.deno.spec.ts`: 14/14 on classic and Nodes 2.0, including "Resize Box keeps the size widgets it hides in Preset Ratio mode out of the layout". Unpatched, that row measures 168 px from `mode` to `interpolation` against a limit of 150.
- On Nodes 2.0, `width` and `height` have no row in Preset Ratio, get their rows back in Manual Input, and lose them again on switching back.

Integration frontend build 6 (`c3490ce1e4`), pack at the pin with `upstream.patch` applied (Run B mode):
- `packs.deno.spec.ts`: 14/14.
- Layout survey: LTX Sequencer measures 375 px on the classic canvas and 351 px on Nodes 2.0 (3864 px unpatched).
