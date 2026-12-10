# deno-custom-nodes: upstream fix

Base commit: e5b4fe12eddd114164b74e1898f6d7150ee34762 (version 0.7.129), the acceptance pin. State: prepared.

## What breaks
**(Deno) Resize Box** (`DenoResolutionSetup`): in Preset Ratio and Keep Input Ratio modes the node hides `width` and `height` by setting their type to `converted-widget` and their `computeSize` to `[0, -4]`, without setting `hidden`. The classic canvas collapses those rows. Nodes 2.0 treats a widget as hidden only through `hidden`, so it still gives each one a socket row, and the node is about 50 px taller than on the classic canvas, with two empty rows between `megapixels` and `divisible_by`.

**LTX Sequencer** (`DenoLTXSequencer`): a new node is created at the height of all its widgets, including the 200 dynamic frame, second and strength widgets (3864 px). Its own fit, `fitSequencerVisibleSize`, returns early on Nodes 2.0, on the assumption that the app shrinks the node. The app keeps an explicit size on both renderers: a KSampler set to 3864 px keeps that height on the classic canvas and on Nodes 2.0 after its widgets are removed without `setSize`. So the node stays 3864 px tall on Nodes 2.0, against 375 px on the classic canvas.

**Multi Image Loader → LTX Sequencer count** (`DenoMultiImageLoader`): the loader refreshes its state from its widgets (`syncLoaderStateFromWidget`: the cards, `_denoImageCount` and the push to connected Sequencers) only from `onDrawBackground` and two timers at creation. Nodes 2.0 never calls `onDrawBackground` for a node, so when `image_paths` or `disabled_image_paths` changes outside the card UI (a programmatic change, an extension, a store write), the cards and the Sequencer's `num_images` stay stale. A card click works, because it calls `setDisabledPaths` directly.

## What the author should change
Resize Box: set `widget.hidden = true` whenever `toggleWidget` hides a widget, and restore the previous value when it shows it again. Before this change, only the crop widgets, which use the hard hide, set `hidden`. The type and `computeSize` changes stay as they were, so the classic canvas is unchanged.

LTX Sequencer: on Nodes 2.0, `fitSequencerVisibleSize` shrinks the node to `computeSize()` height unless the user has resized it, using the existing auto-sizing flag so the shrink doesn't count as a manual resize. It still never grows the node.

Multi Image Loader: run `syncLoaderStateFromWidget` from a 200 ms watch on the node (cleared in `onRemoved` or once the node leaves its graph), not only from drawing. The function already returns early when neither widget value has changed, so the watch costs two comparisons per tick. The `onDrawBackground` hook stays, so the classic canvas is unchanged.

All three are in `upstream.patch` (`web/js/deno_res_helper.js` and `web/js/deno_extra_nodes.js`). Red/green evidence for the loader sync: `probe.denoSync.spec.ts` (DIRK4), pending.

There is no stand-in: the pinned pack's other rows pass on Nodes 2.0 with frontend #24558, so this folder carries only the patch. In Run A both rows are punted as patch-only; Run B proves them.

## Evidence
Integration frontend build 4 (`7720e37aed`), pack at the pin with `upstream.patch` applied:
- `packs.deno.spec.ts`: 14/14 on classic and Nodes 2.0, including "Resize Box keeps the size widgets it hides in Preset Ratio mode out of the layout". Unpatched, that row measures 168 px from `mode` to `interpolation` against a limit of 150.
- On Nodes 2.0, `width` and `height` have no row in Preset Ratio, get their rows back in Manual Input, and lose them again on switching back.

Integration frontend build 6 (`c3490ce1e4`), pack at the pin with `upstream.patch` applied (Run B mode):
- `packs.deno.spec.ts`: 14/14.
- Layout survey: LTX Sequencer measures 375 px on the classic canvas and 351 px on Nodes 2.0 (3864 px unpatched).
