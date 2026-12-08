# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` and from `upstream_status.json`
(written by the nightly signature job). Regenerate with `python scripts/generate.py`.

| Pack | Node or extension | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| comfyui-custom-scripts | `MathExpression\|pysssss` | NC-01 (FRONT-5113): the result is painted in onDrawForeground, which Nodes 2.0 never calls | [`upstream.patch`](compat/comfyui-custom-scripts/upstream.patch) | [`609f3afaa7`](https://github.com/pythongosssss/ComfyUI-Custom-Scripts/commit/609f3afaa74b2f88ef9ce8d939626065e3247469) | prepared |
| comfyui-mxtoolkit | `mxSlider` | NC-01 (FRONT-4441): the slider is painted in onDrawForeground, which Nodes 2.0 never calls | [`upstream.patch`](compat/comfyui-mxtoolkit/upstream.patch) | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
