# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` by `python scripts/generate.py`.

| Pack | Node | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| comfy-mtb | `Text To Image (mtb)` | Nodes 2.0 leaves every canvas-drawn widget's last_y at 0, and mtb's colour widget opens a picker for every colour widget whose last_y range contains the click, so one click on Text To Image opens 2 pickers | [`upstream.patch`](compat/comfy-mtb/upstream.patch) | [`b35b5d8a17`](https://github.com/melMass/comfy_mtb/commit/b35b5d8a17c0d59e80a8b3627b679c2c1003d04f) | prepared |
| comfy-mtb | `Batch Shape (mtb)` | Nodes 2.0 leaves every canvas-drawn widget's last_y at 0, and mtb's colour widget opens a picker for every colour widget whose last_y range contains the click, so one click on Batch Shape opens 3 pickers | [`upstream.patch`](compat/comfy-mtb/upstream.patch) | [`b35b5d8a17`](https://github.com/melMass/comfy_mtb/commit/b35b5d8a17c0d59e80a8b3627b679c2c1003d04f) | prepared |
| comfy-mtb | `Mask To Image (mtb)` | Nodes 2.0 leaves every canvas-drawn widget's last_y at 0, and mtb's colour widget opens a picker for every colour widget whose last_y range contains the click, so one click on Mask To Image opens 2 pickers | [`upstream.patch`](compat/comfy-mtb/upstream.patch) | [`b35b5d8a17`](https://github.com/melMass/comfy_mtb/commit/b35b5d8a17c0d59e80a8b3627b679c2c1003d04f) | prepared |
| comfyui-mxtoolkit | `mxSlider` | The slider is painted in onDrawForeground, which Nodes 2.0 never calls, so no slider is shown. | none | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
