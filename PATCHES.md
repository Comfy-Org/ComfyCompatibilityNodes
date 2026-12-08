# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` and from `upstream_status.json`
(written by the nightly signature job). Regenerate with `python scripts/generate.py`.

| Pack | Node or extension | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| comfyui-mxtoolkit | `mxSlider` | NC-01 (FRONT-4441): the slider is painted in onDrawForeground, which Nodes 2.0 never calls | [`upstream.patch`](compat/comfyui-mxtoolkit/upstream.patch) | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
| crt-nodes | `YuEMusicGenerator` | NC-01 (FRONT-5116): the run output from the `executed` event is applied in onDrawForeground, which Nodes 2.0 never calls, so the player never loads the generated audio | [`upstream.patch`](compat/crt-nodes/upstream.patch) | [`6b8c97f59c`](https://github.com/PGCRT/CRT-Nodes/commit/6b8c97f59c30b0d04b49f40e1b666ae93c72a458) | prepared |
