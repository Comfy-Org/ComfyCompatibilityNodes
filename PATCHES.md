# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` and from `upstream_status.json`
(written by the nightly signature job). Regenerate with `python scripts/generate.py`.

| Pack | Node or extension | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| comfyui-mxtoolkit | `mxSlider` | NC-01 (FRONT-4441): the slider is painted in onDrawForeground, which Nodes 2.0 never calls | [`upstream.patch`](compat/comfyui-mxtoolkit/upstream.patch) | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
| comfyui_ttp_toolset | `TTP_Smart_Tile_Interactive_Crop_Experimental` | NC-14 (FRONT-5122): the tile editor's row height comes from widget.computeSize overrides, which Nodes 2.0 ignores, so the editor is drawn too high, covers the auto-detect widgets and runs past the node | [`upstream.patch`](compat/comfyui_ttp_toolset/upstream.patch) | [`c8889e40e9`](https://github.com/TTPlanetPig/Comfyui_TTP_Toolset/commit/c8889e40e90e293226cc6810c7d27b9c17300da6) | prepared |
