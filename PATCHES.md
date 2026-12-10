# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` by `python scripts/generate.py`.

| Pack | Node | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| comfyui-mxtoolkit | `mxSlider` | The slider is painted in onDrawForeground, which Nodes 2.0 never calls, so no slider is shown. | none | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
| comfyui-rmbg | `AILab_Canvas` | Canvas sizes itself from the panel's y position recorded while the classic canvas draws it, which Nodes 2.0 never does; its fallback estimate counts the hidden widgets' input slots, so the node is about 136 px taller than its rows on Nodes 2.0 | [`upstream.patch`](compat/comfyui-rmbg/upstream.patch) | [`4d738d23ae`](https://github.com/1038lab/ComfyUI-RMBG/commit/4d738d23aef4dbdd2951fa0fc1d454dcef19ca61) | prepared |
