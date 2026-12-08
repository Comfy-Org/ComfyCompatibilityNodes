# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` by `python scripts/generate.py`.

| Pack | Node | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| comfyui-mxtoolkit | `mxSlider` | The slider is painted in onDrawForeground, which Nodes 2.0 never calls, so no slider is shown. | none | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
| efficiency-nodes-comfyui | none | The animated sampler preview is a page element placed from a widget draw callback, which Nodes 2.0 never calls, so it does not follow the node; the patch returns it through the standard animated output. | [`upstream.patch`](compat/efficiency-nodes-comfyui/upstream.patch) | [`4579b7d607`](https://github.com/jags111/efficiency-nodes-comfyui/commit/4579b7d6076b2870998a08f5d37883fbc8261ff2) | prepared |
