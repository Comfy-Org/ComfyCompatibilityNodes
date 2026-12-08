# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` and from `upstream_status.json`
(written by the nightly signature job). Regenerate with `python scripts/generate.py`.

| Pack | Node or extension | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| comfyui-mixlab-nodes | `GridInput` | NC-11 (FRONT-5117): the Add Box, Set Box and Upload JSON buttons are a page overlay placed from the canvas transform in widget.draw, which Nodes 2.0 never calls | [`upstream.patch`](compat/comfyui-mixlab-nodes/upstream.patch) | [`e8c9ff55c7`](https://github.com/shadowcz007/comfyui-mixlab-nodes/commit/e8c9ff55c78da92ed8dc06c3943d7a149f7111a3) | prepared |
| comfyui-mixlab-nodes | `SvgImage` | NC-11 (FRONT-5117): the SVG upload field and preview are a page overlay placed from the canvas transform in widget.draw, which Nodes 2.0 never calls | [`upstream.patch`](compat/comfyui-mixlab-nodes/upstream.patch) | [`e8c9ff55c7`](https://github.com/shadowcz007/comfyui-mixlab-nodes/commit/e8c9ff55c78da92ed8dc06c3943d7a149f7111a3) | prepared |
| comfyui-mxtoolkit | `mxSlider` | NC-01 (FRONT-4441): the slider is painted in onDrawForeground, which Nodes 2.0 never calls | [`upstream.patch`](compat/comfyui-mxtoolkit/upstream.patch) | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
