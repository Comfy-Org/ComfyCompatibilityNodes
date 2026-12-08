# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` by `python scripts/generate.py`.

| Pack | Node | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| comfyui-easy-use | `easy imageChooser` | The images are drawn in onDrawBackground and hit-tested in onMouseDown, which Nodes 2.0 never calls, so a paused run shows nothing to pick. | [`upstream.patch`](compat/comfyui-easy-use/upstream.patch) | [`f141539dfe`](https://github.com/yolain/ComfyUI-Easy-Use/commit/f141539dfea4e69ac742967d5380cf97d60c007d) | prepared |
| comfyui-mxtoolkit | `mxSlider` | The slider is painted in onDrawForeground, which Nodes 2.0 never calls, so no slider is shown. | none | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
