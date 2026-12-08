# efficiency-nodes-comfyui: upstream fix

Base commit: 4579b7d6076b2870998a08f5d37883fbc8261ff2 (version 1.0.9). It is both the upstream default branch head and the acceptance pin. State: prepared.

This folder has no compat nodes. The fix is only in the patch.

## What breaks on Nodes 2.0
- **KSampler (Efficient)** (and the Adv. and SDXL samplers, which share `TSC_KSampler.sample`): when the AnimateDiff script runs, the node returns its animation under a custom `gifs` key, and `js/gif_preview.js` builds the `<img>` or `<video>` by hand. It appends the element to `document.body` and positions it from the canvas transform in a widget `draw` callback. Nodes 2.0 never calls that callback, so the element stays near the page corner and does not follow the node.

The path is currently unreachable on a stock install. The `AnimateDiff Script` node that sets `script["anim"]` has been inside a string literal since 81dc375 (2024-01-30), and it imports `AnimateDiffCombine_Deprecated`, which current AnimateDiff-Evolved no longer has. The patch makes the preview correct for when the script comes back.

## What the author should change
Return the animation through the standard UI output that core uses for animated results (`SavedImages` with `is_animated`, `PreviewVideo`, SaveAnimatedWEBP), and let the frontend draw it. The patch is `upstream.patch`:

- `efficiency_nodes.py`: `{"gifs": gifs, "images": list()}` becomes `{"images": gifs, "animated": (True,)}`. Current AnimateDiff-Evolved's own deprecated combine node returns the same shape.
- `js/gif_preview.js`: deleted. It only handled `gifs`, and no other pack file imports it.

Both files use CRLF line endings, so apply the patch with `git am --keep-cr` or `git apply`.

The frontend then shows animated WebP as an `<img>` and video formats as a `<video>` inside the node, on the classic canvas and on Nodes 2.0. **GIF does not show on either renderer yet.** The frontend's `isVideoOutput` counts any animated output that is not `.webp` or `.png` as video, so a `.gif` goes to the video player on the classic canvas and is filtered out on Nodes 2.0. That is a frontend fix (treat `.gif` like `.webp` and `.png`). It also affects AnimateDiff-Evolved's own combine node.

## SKIPs
- **KSampler (Efficient) GIF preview row**: SKIP, punted: preview output is unreachable at upstream HEAD (AnimateDiff Script disabled since 81dc375). The patch stays prepared for when the script returns. GIF output also needs the frontend `isVideoOutput` fix, which DIRK3 owns.
- **Compat node**: SKIP. The broken code is the pack's output shape and a global extension, and the preview path is unreachable on a stock install.

## Evidence
Frontend main d1983d5710. The preview is delivered with a dispatched `executed` message, because the AnimateDiff path cannot run.

| Setup | classic | Nodes 2.0 |
|---|---|---|
| Upstream HEAD + `upstream.patch`, no compat pack, local `compat.efficiency.spec.ts` (`images` + `animated` output, inside the node and follows a pan, no page-level element; LoRA rows; seed button) | 4/5 pass (GIF fails) | 4/5 pass (GIF fails) |
| Upstream HEAD + `upstream.patch`, no compat pack, `packs.efficiency.spec.ts` | 0/3 pass (`efficiency.gif_preview` is in the pinned extension list) | 0/3 pass (same) |
| Upstream HEAD, unpatched, no compat pack, `packs.efficiency.spec.ts` | 3/3 pass | 2/3 pass (the `gifs` preview is outside the node) |
