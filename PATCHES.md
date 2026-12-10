# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` by `python scripts/generate.py`.

| Pack | Node | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| comfyui-deno-custom-nodes | `DenoResolutionSetup` | Resize Box hides its width and height widgets by type and computeSize alone, without hidden, so Nodes 2.0 still gives each a row and the node is about 50 px taller than on the classic canvas | [`upstream.patch`](compat/comfyui-deno-custom-nodes/upstream.patch) | [`e5b4fe12ed`](https://github.com/Deno2026/comfyui-deno-custom-nodes/commit/e5b4fe12eddd114164b74e1898f6d7150ee34762) | prepared |
| comfyui-deno-custom-nodes | `DenoLTXSequencer` | LTX Sequencer skips its own fit on Nodes 2.0, so it keeps the height of all 200 dynamic widgets; and the Multi Image Loader updates the count it reports only when it is drawn, which Nodes 2.0 never does, so a programmatic change to its paths leaves the Sequencer's image count stale | [`upstream.patch`](compat/comfyui-deno-custom-nodes/upstream.patch) | [`e5b4fe12ed`](https://github.com/Deno2026/comfyui-deno-custom-nodes/commit/e5b4fe12eddd114164b74e1898f6d7150ee34762) | prepared |
| comfyui-deno-custom-nodes | `DenoMultiImageLoader` | The Multi Image Loader renders its cards and updates its image count from its widgets only in onDrawBackground, which Nodes 2.0 never calls, so after a programmatic change to its paths the cards stay empty and connected Sequencers keep a stale count | [`upstream.patch`](compat/comfyui-deno-custom-nodes/upstream.patch) | [`e5b4fe12ed`](https://github.com/Deno2026/comfyui-deno-custom-nodes/commit/e5b4fe12eddd114164b74e1898f6d7150ee34762) | prepared |
| comfyui-mxtoolkit | `mxSlider` | The slider is painted in onDrawForeground, which Nodes 2.0 never calls, so no slider is shown. | none | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
