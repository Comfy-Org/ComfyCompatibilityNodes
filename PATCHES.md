# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` by `python scripts/generate.py`.

| Pack | Node | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| cg-use-everywhere | none | Double-clicking an input slot to rename it opens the restrictions editor on Nodes 2.0; the patch opens the editor from node.onDblClick instead, which needs frontend #25156. | [`upstream.patch`](compat/cg-use-everywhere/upstream.patch) | [`c598ea8287`](https://github.com/chrisgoringe/cg-use-everywhere/commit/c598ea8287d605b7798e2aa1f5e7ed5c3116f8c8) | prepared |
| comfy-mtb | none | Curve handles are clipped and its clicks land offset on Nodes 2.0. | [`upstream.patch`](compat/comfy-mtb/upstream.patch) | [`b35b5d8a17`](https://github.com/melMass/comfy_mtb/commit/b35b5d8a17c0d59e80a8b3627b679c2c1003d04f) | prepared |
| comfyui-custom-scripts | none | Workflow Image export repaints the graph onto its own canvas, so on Nodes 2.0 the exported image has no nodes in it. | [`upstream.patch`](compat/comfyui-custom-scripts/upstream.patch) | [`609f3afaa7`](https://github.com/pythongosssss/ComfyUI-Custom-Scripts/commit/609f3afaa74b2f88ef9ce8d939626065e3247469) | prepared |
| comfyui-mixlab-nodes | `GridInput` | NC-11 (FRONT-5117): the Add Box, Set Box and Upload JSON buttons are a page overlay placed from the canvas transform in widget.draw, which Nodes 2.0 never calls | [`upstream.patch`](compat/comfyui-mixlab-nodes/upstream.patch) | [`e8c9ff55c7`](https://github.com/shadowcz007/comfyui-mixlab-nodes/commit/e8c9ff55c78da92ed8dc06c3943d7a149f7111a3) | prepared |
| comfyui-mixlab-nodes | `SvgImage` | NC-11 (FRONT-5117): the SVG upload field and preview are a page overlay placed from the canvas transform in widget.draw, which Nodes 2.0 never calls | [`upstream.patch`](compat/comfyui-mixlab-nodes/upstream.patch) | [`e8c9ff55c7`](https://github.com/shadowcz007/comfyui-mixlab-nodes/commit/e8c9ff55c78da92ed8dc06c3943d7a149f7111a3) | prepared |
| comfyui-mxtoolkit | `mxSlider` | The slider is painted in onDrawForeground, which Nodes 2.0 never calls, so no slider is shown. | none | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
