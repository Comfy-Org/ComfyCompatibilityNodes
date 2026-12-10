# deno-custom-nodes: upstream fix

Base commit: e5b4fe12eddd114164b74e1898f6d7150ee34762 (version 0.7.129), the acceptance pin. State: prepared.

## What breaks
**(Deno) Resize Box** (`DenoResolutionSetup`): in Preset Ratio and Keep Input Ratio modes the node hides `width` and `height` by setting their type to `converted-widget` and their `computeSize` to `[0, -4]`, without setting `hidden`. The classic canvas collapses those rows. Nodes 2.0 treats a widget as hidden only through `hidden`, so it still gives each one a socket row, and the node is about 50 px taller than on the classic canvas, with two empty rows between `megapixels` and `divisible_by`.

**LTX Sequencer** (`DenoLTXSequencer`): a new node is created at the height of all its widgets, including the 200 dynamic frame, second and strength widgets (3864 px). Its own fit, `fitSequencerVisibleSize`, returns early on Nodes 2.0, on the assumption that the app shrinks the node. The app keeps an explicit size on both renderers: a KSampler set to 3864 px keeps that height on the classic canvas and on Nodes 2.0 after its widgets are removed without `setSize`. So the node stays 3864 px tall on Nodes 2.0, against 375 px on the classic canvas.

**Multi Image Loader → LTX Sequencer count** (`DenoMultiImageLoader`): the loader refreshes its state from its widgets (`syncLoaderStateFromWidget`: the cards, `_denoImageCount` and the push to connected Sequencers) only from `onDrawBackground` and two timers at creation. Nodes 2.0 never calls `onDrawBackground` for a node, so when `image_paths` or `disabled_image_paths` changes outside the card UI (a programmatic change, an extension, a store write), the cards and the Sequencer's `num_images` stay stale. A card click works, because it calls `setDisabledPaths` directly. Undo, paste and load recreate the node, and the loader's two creation timers (50 and 250 ms) re-sync it then, so those work but only through those timers.

**H3 Reference Image Loader** (`DenoMiniMaxH3ReferenceImageLoader`): its images use the same loader code, so they have the same gap. Its audio panel (`deno_minimax_h3_audio.js`) re-renders from `audio_sources` and refreshes its connection note only from `onDrawBackground` and after its own edits, so on Nodes 2.0 a programmatic `audio_sources` change leaves the audio rows and outputs stale, and the note ("connect every enabled audio output…", "connect audio_vae…") doesn't follow link changes.

**Video Compare** (`DenoVideoCompare`): its playback loop stops when its DOM root leaves the page (the loop sees `isConnected` false and records whether it was playing), and only `onDrawBackground` restarts it when the root is back. On Nodes 2.0 the comparison stays frozen and playback doesn't resume after the panel is re-attached.

**Image paste into a loader** (both loaders): each loader adds a capturing `paste` listener on `document` when the node is created, removes it in `onRemoved`, and takes an image paste whenever the node is one of the selected nodes, with `stopImmediatePropagation`. So a node that is created but never added keeps a document listener, and with two loaders selected each one uploads and appends the same pasted image.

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

H3 audio panel, with no new timers: `setupH3AudioPanel` receives the loader's `syncLoaderStateWhenSet` and gives `audio_sources` the same delegating `value` accessor, which re-renders the panel after a programmatic set. The panel's own commits and the node's `configure` skip it (configure keeps the pack's re-render after `onConfigure`). The connection note refreshes on the node's `onConnectionsChange` and when the pointer enters the panel, as well as on every draw. A link change made only on the H3 node (`audio_vae`) reaches the note on the next of those, not at once.

Video Compare: a `ResizeObserver` on the DOM root runs the draw hook's resume (`resumeWhenAttached`) when the root is laid out again; it is disconnected when the node is disposed. The draw hook stays.

Image paste, a fix over the original, which took every image paste for every selected loader: the listener exists only while the node is in a graph (added in `onAdded`, or at setup when the node is already in one, and removed in `onRemoved`), and it acts only when the node is the only selected node and the clipboard holds an image. Any other paste is left alone, with no `preventDefault`, so pasting nodes on the canvas still works.

All of these are in `upstream.patch` (`web/js/deno_res_helper.js`, `web/js/deno_extra_nodes.js`, `web/js/deno_minimax_h3_audio.js` and `web/js/deno_video_compare.js`). Red/green evidence for the loader sync: `probe.denoSync.spec.ts` (DIRK4), pending.

## Stand-ins
Until the author ships the patch, `DenoResolutionSetup (Compat)`, `DenoLTXSequencer (Compat)`, `DenoMultiImageLoader (Compat)`, `DenoMiniMaxH3ReferenceImageLoader (Compat)` and `DenoVideoCompare (Compat)` carry the same fixes. Their frontend code is in `web/comfyui-deno-custom-nodes/`, copied from the pinned pack under its GPL-3.0 licence (`LICENSE` there; each file says what changed):
- `resolution_setup.js`: all of `deno_res_helper.js` except three unused functions, two unused constants and the test hook. It is registered for the stand-in only and sets `widget.hidden` as the patch does. A crop or anchor drag no longer listens for `mouseup` and `blur` on `window`. It holds pointer capture on the canvas and ends on `lostpointercapture`, which fires on release, on blur and when the app takes the pointer back.
- `ltx_sequencer.js`: only the Sequencer's code from `deno_extra_nodes.js`, about 2,200 of its 4,850 lines: no loader, H3 reference loader or LTX preset loader code, no imports of the pack's other modules, and no test hook. It has the patch's Nodes 2.0 fit. Its peer scan, which clones state and syncs strengths and counts between Sequencers, treats both `DenoLTXSequencer` and `DenoLTXSequencer (Compat)` as peers but only sets up its own type. It keeps its own registry instead of the pack's `window.__denoLtxSequencerNodes`.
- `loader_core.js` (registers nothing): the loader shared by both loader stand-ins, the `patchMultiImageLoader`/`setupMultiImageLoader` code from `deno_extra_nodes.js` (about 2,000 lines), with the patch's loader sync: `onConfigure` calls `syncLoaderStateFromWidget`, and `image_paths` and `disabled_image_paths` get the delegating `value` accessors. It keeps the pack's layout-version configure wrapper, which only the H3 loader uses. Its push (`notifyConnectedSequencers`) names both `DenoLTXSequencer` and `DenoLTXSequencer (Compat)`. The audio panel is passed in through `options.setupReferenceAudio`, so the Multi Image Loader stand-in doesn't load it. Two listeners outside the node are gone: the middle-button pan holds pointer capture on the panel instead of listening on `window`, and the folder browser follows its list with a `ResizeObserver` instead of the window's `resize`. Image paste uses `image_paste.js`.
- `multi_image_loader.js` and `h3_reference_loader.js`: each registers its stand-in with the pack's options for that loader (17 and 29 lines).
- `h3_audio_panel.js` (registers nothing): `deno_minimax_h3_audio.js` with the patch's panel sync. It exports only `setupH3AudioPanel`.
- `image_paste.js` (registers nothing, no imports): the paste rule above, tested in `tests/web/denoImagePaste.test.mjs`.
- `video_compare.js`: all of `deno_video_compare.js` except its test hook, registered for the stand-in only, with the patch's `ResizeObserver` resume. Unlike the pack, it adds no listeners outside its own root: its two middle-button drags (graph pan, and horizontal pan in fullscreen) hold pointer capture on the root (`pointer_drag.js`, tested in `tests/web/denoPointerDrag.test.mjs`) instead of listening on `window`, and it hears `fullscreenchange` on the root, where the event is fired and from which it bubbles, instead of on `document`. The patch keeps the pack's `window` and `document` listeners: they are removed on release and on dispose, and cause no wrong behaviour.
- The loader count reaches a stand-in Sequencer without drawing. Like the patch, the stand-in derives the count on read from the loader's widgets before it falls back to `_denoImageCount`. So an undo, a paste or a programmatic change on the original loader reaches the stand-in, even unpatched.
- Timers: the stand-ins add none. Every `setTimeout`, `setInterval`, `requestAnimationFrame` and `queueMicrotask` in them is a line copied unchanged from the pinned pack: Video Compare's 40 ms playback-start poll with its 1.5 s cap, its render loop, label frames and setup microtasks, the H3 audio panel's layout frame and configure microtasks, the Sequencer's 800 ms poll (`__denoCountPoll`), its 0/50/140/320 ms reads after a connection change, its creation and configure-settle timers, the loader's 50 and 250 ms creation syncs, and Resize Box's two microtasks. The 800 ms poll and the loader's creation timers stay as inherited pack behaviour; correctness doesn't depend on either. The poll is how a stand-in Sequencer notices a change on an original loader, because an original loader never pushes to a stand-in (below).

One-way limit: an original loader never pushes to a stand-in Sequencer; a stand-in loader pushes to both. The original Multi Image Loader pushes its count only to nodes whose class is `DenoLTXSequencer` (`notifyConnectedSequencers`), so a stand-in Sequencer behind an original loader learns the count only through the pack's own 800 ms poll and its connection-change reads (at most 800 ms late). The patch doesn't change that, because the push still names the original class.

H3 audio limit: the pack's `DenoMiniMaxH3ReferenceToVideo` treats an audio link as a DENO reference only when its origin's `class_type` is `DenoMiniMaxH3ReferenceImageLoader` (`_ordered_audio_links` in `deno_minimax_h3_reference.py`). Audio from the stand-in loader counts as standalone audio. Enabled rows still reach H3 in link order, but the reference-number checks are skipped. A disabled row that is still connected sends its `ExecutionBlocker`, which blocks the H3 node, where the original drops that row from the dependencies. Image references aren't affected. Until the patch ships, disconnect disabled audio rows from a stand-in loader, or use the original loader for audio.

## Draw-gated nodes
Nodes 2.0 never calls `onDrawBackground`; it calls `onDrawForeground` since #24558. Every deno node whose frontend uses either hook, at the pin:

| Node | Hook | What breaks on Nodes 2.0 | Covered by |
|---|---|---|---|
| Multi Image Loader | `onDrawBackground` → `syncLoaderStateFromWidget` | after a programmatic paths change: no cards, count 0, no push | `upstream.patch`, `DenoMultiImageLoader (Compat)` |
| H3 Reference Image Loader (`DenoMiniMaxH3ReferenceImageLoader`) | the shared loader sync, and `onDrawBackground` → audio panel `sync()` and `updateConnectionNote()` | images as above; the audio panel after a programmatic `audio_sources` change, and the connection note after a link change, stay stale | `upstream.patch`, `DenoMiniMaxH3ReferenceImageLoader (Compat)` (`loader_core.js` and `h3_audio_panel.js`) |
| Video Compare (`DenoVideoCompare`) | `onDrawBackground` → resume after the DOM root re-attaches | after a detach and re-attach the comparison stays frozen and playback doesn't resume | `upstream.patch`, `DenoVideoCompare (Compat)` |
| Resize Box | `onDrawForeground` → summary and crop preview | nothing; no state is draw-gated | #24558 |
| Help button on every deno node (`deno_node_help.js`) | `onDrawForeground` → help and tip buttons | drawn since #24558 | help plan (won't fix) |
| RTX VFX Easy Upscale | `onDrawBackground` → hides the native preview | nothing; Nodes 2.0 hides it through `hideOutputImages` | not needed |

The Python side is the usual delegate: schema and execution come from the original classes, so a swap keeps every link and widget value.

## Evidence
Integration frontend build 4 (`7720e37aed`), pack at the pin with `upstream.patch` applied:
- `packs.deno.spec.ts`: 14/14 on classic and Nodes 2.0, including "Resize Box keeps the size widgets it hides in Preset Ratio mode out of the layout". Unpatched, that row measures 168 px from `mode` to `interpolation` against a limit of 150.
- On Nodes 2.0, `width` and `height` have no row in Preset Ratio, get their rows back in Manual Input, and lose them again on switching back.

Integration frontend build 6 (`c3490ce1e4`), pack at the pin with `upstream.patch` applied (Run B mode):
- `packs.deno.spec.ts`: 14/14.
- Layout survey: LTX Sequencer measures 375 px on the classic canvas and 351 px on Nodes 2.0 (3864 px unpatched).
