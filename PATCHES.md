# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` by `python scripts/generate.py`.

| Pack | Node | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| comfyui-custom-scripts | none | Workflow Image export repaints the graph onto its own canvas, so on Nodes 2.0 the exported image has no nodes in it; autocomplete attaches to the classic textarea, so Nodes 2.0 prompts offer no words. | [`upstream.patch`](compat/comfyui-custom-scripts/upstream.patch) | [`609f3afaa7`](https://github.com/pythongosssss/ComfyUI-Custom-Scripts/commit/609f3afaa74b2f88ef9ce8d939626065e3247469) | prepared |
| comfyui-mxtoolkit | `mxSlider` | The slider is painted in onDrawForeground, which Nodes 2.0 never calls, so no slider is shown. | none | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
