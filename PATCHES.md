# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` by `python scripts/generate.py`.

| Pack | Node | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| comfyui-mxtoolkit | `mxSlider` | The slider is painted in onDrawForeground, which Nodes 2.0 never calls, so no slider is shown. | none | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
| comfyui_tinyterranodes | `ttN advanced xyPlot` | FRONT-5123: the plot boxes' completion menu listens on widget.inputEl, which is not the textarea Nodes 2.0 shows, so clicking or typing in a plot box opens nothing | [`upstream.patch`](compat/comfyui_tinyterranodes/upstream.patch) | [`15411635b1`](https://github.com/TinyTerra/ComfyUI_tinyterraNodes/commit/15411635b1d49794372e730091654521e3155dce) | prepared |
