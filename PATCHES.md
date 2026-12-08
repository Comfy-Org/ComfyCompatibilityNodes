# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` and from `upstream_status.json`
(written by the nightly signature job). Regenerate with `python scripts/generate.py`.

| Pack | Node or extension | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| comfyui-mxtoolkit | `mxSlider` | NC-01 (FRONT-4441): the slider is painted in onDrawForeground, which Nodes 2.0 never calls | [`upstream.patch`](compat/comfyui-mxtoolkit/upstream.patch) | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
| comfyui_fill-nodes | `FL_GradGenerator` | NC-01/NC-02 (FRONT-4441, FRONT-4442): the gradient editor is painted in onDrawBackground and edited through node mouse callbacks, which Nodes 2.0 never calls | [`upstream.patch`](compat/comfyui_fill-nodes/upstream.patch) | [`a32f9b6a5a`](https://github.com/filliptm/ComfyUI_Fill-Nodes/commit/a32f9b6a5a55528731d9e6c38a2fd2ce89cb2819) | prepared |
| comfyui_fill-nodes | `FL_SaveImages` | NC-01 (FRONT-4441): the folder tree is painted in onDrawBackground and picked through onMouseDown, which Nodes 2.0 never calls | [`upstream.patch`](compat/comfyui_fill-nodes/upstream.patch) | [`a32f9b6a5a`](https://github.com/filliptm/ComfyUI_Fill-Nodes/commit/a32f9b6a5a55528731d9e6c38a2fd2ce89cb2819) | prepared |
| comfyui_fill-nodes | `FL_ImageAdjuster` | NC-01/NC-08 (FRONT-4441, FRONT-4471): the preview is painted in onDrawBackground below widget.last_y, neither of which Nodes 2.0 provides | [`upstream.patch`](compat/comfyui_fill-nodes/upstream.patch) | [`a32f9b6a5a`](https://github.com/filliptm/ComfyUI_Fill-Nodes/commit/a32f9b6a5a55528731d9e6c38a2fd2ce89cb2819) | prepared |
