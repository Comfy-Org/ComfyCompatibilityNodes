# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` by `python scripts/generate.py`.

| Pack | Node | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| cg-use-everywhere | none | Double-clicking an input slot to rename it opens the restrictions editor on Nodes 2.0; the patch opens the editor from node.onDblClick instead, which needs frontend #25156. | [`upstream.patch`](compat/cg-use-everywhere/upstream.patch) | [`c598ea8287`](https://github.com/chrisgoringe/cg-use-everywhere/commit/c598ea8287d605b7798e2aa1f5e7ed5c3116f8c8) | prepared |
| comfy-mtb | none | Curve handles are clipped and its clicks land offset on Nodes 2.0. | [`upstream.patch`](compat/comfy-mtb/upstream.patch) | [`b35b5d8a17`](https://github.com/melMass/comfy_mtb/commit/b35b5d8a17c0d59e80a8b3627b679c2c1003d04f) | prepared |
| comfyui-mxtoolkit | `mxSlider` | The slider is painted in onDrawForeground, which Nodes 2.0 never calls, so no slider is shown. | none | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
