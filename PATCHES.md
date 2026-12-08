# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` by `python scripts/generate.py`.

| Pack | Node | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| comfyui-mxtoolkit | `mxSlider` | The slider is painted in onDrawForeground, which Nodes 2.0 never calls, so no slider is shown. | none | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
| crt-nodes | none | YuEMusicGenerator applies its run output in onDrawForeground, so it depends on the renderer drawing the node. | [`upstream.patch`](compat/crt-nodes/upstream.patch) | [`6b8c97f59c`](https://github.com/PGCRT/CRT-Nodes/commit/6b8c97f59c30b0d04b49f40e1b666ae93c72a458) | prepared |
