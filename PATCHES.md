# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` by `python scripts/generate.py`.

| Pack | Node | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| comfyui-mxtoolkit | `mxSlider` | The slider is painted in onDrawForeground, which Nodes 2.0 never calls, so no slider is shown. | none | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
| comfyui_custom_nodes_alekpet | none | Speak text and Recognize speech are a button row placed over the classic prompt textarea, which Nodes 2.0 doesn't show, so a Nodes 2.0 prompt has no speech buttons. | [`upstream.patch`](compat/comfyui_custom_nodes_alekpet/upstream.patch) | [`7bc4c10f24`](https://github.com/AlekPet/ComfyUI_Custom_Nodes_AlekPet/commit/7bc4c10f2407ee63d5900b0e69c13cee41a11a1a) | prepared |
