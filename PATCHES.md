# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` by `python scripts/generate.py`.

| Pack | Node | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| comfyui-inspire-pack | none | LoadImage //Inspire's imgs setter throws when the frontend clears node.imgs; the patch stores an empty value as it is. Upstream fixed it in 7700f10. | [`upstream.patch`](compat/comfyui-inspire-pack/upstream.patch) | [`2f36f94107`](https://github.com/ltdrdata/ComfyUI-Inspire-Pack/commit/2f36f941076d29155b3b73b1b4f2b97a1aae61b1) | fixed upstream |
| comfyui-mxtoolkit | `mxSlider` | The slider is painted in onDrawForeground, which Nodes 2.0 never calls, so no slider is shown. | none | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
