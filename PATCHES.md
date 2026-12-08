# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` and from `upstream_status.json`
(written by the nightly signature job). Regenerate with `python scripts/generate.py`.

| Pack | Node or extension | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| cg-use-everywhere | slot-double-click (extension) | NC-18 (FRONT-4481): double-clicking an input slot or widget on a Use Everywhere node opens the restrictions editor instead of renaming the slot | [`upstream.patch`](compat/cg-use-everywhere/upstream.patch) | [`c598ea8287`](https://github.com/chrisgoringe/cg-use-everywhere/commit/c598ea8287d605b7798e2aa1f5e7ed5c3116f8c8) | prepared |
| comfyui-mxtoolkit | `mxSlider` | NC-01 (FRONT-4441): the slider is painted in onDrawForeground, which Nodes 2.0 never calls | [`upstream.patch`](compat/comfyui-mxtoolkit/upstream.patch) | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
