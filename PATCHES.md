# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` by `python scripts/generate.py`.

| Pack | Node | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| comfyui-mxtoolkit | `mxSlider` | The slider is painted in onDrawForeground, which Nodes 2.0 never calls, so no slider is shown. | none | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
| rgthree-comfy | `Power Lora Loader (rgthree)` | Each lora row's menu (show info, toggle, move up or down, remove) opens only from a right-click that the canvas hit-tests against the row, which Nodes 2.0 never does, so on Nodes 2.0 a row can't be moved or removed. | [`upstream.patch`](compat/rgthree-comfy/upstream.patch) | [`bc48c6aaec`](https://github.com/rgthree/rgthree-comfy/commit/bc48c6aaeca87bedbc14245d89f9bc6be37a630e) | prepared |
