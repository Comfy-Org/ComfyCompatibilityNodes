# Upstream patches

Generated from the `PACK` declarations in `compat/*/__init__.py` by `python scripts/generate.py`.

| Pack | Node | Issue | Patch | Upstream base | State |
| --- | --- | --- | --- | --- | --- |
| comfyui-mxtoolkit | `mxSlider` | The slider is painted in onDrawForeground, which Nodes 2.0 never calls, so no slider is shown. | none | [`7f7a0e584f`](https://github.com/Smirnov75/ComfyUI-mxToolkit/commit/7f7a0e584f12078a1c589645d866ae96bad0cc35) | not prepared yet |
| tts_audio_suite | `OmniVoiceInstructionBuilderNode` | NC-14 (FRONT-5122): the builder panel is sized from widget.last_y and computeSize overrides, which Nodes 2.0 does not use, so the panel is drawn about 60 px too high, over the title bar | [`upstream.patch`](compat/tts_audio_suite/upstream.patch) | [`fd40291c7a`](https://github.com/diodiogod/TTS-Audio-Suite/commit/fd40291c7a48e61bc33900d63932cd7e241c9415) | prepared |
| tts_audio_suite | `SRTAdvancedOptionsNode` | NC-14 (FRONT-5122): the options panel is an 8 px DOM widget that overflows into a fake spacer widget's row, so on Nodes 2.0 it is drawn far above its row, outside the node, and its controls cannot be clicked where they appear | [`upstream.patch`](compat/tts_audio_suite/upstream.patch) | [`fd40291c7a`](https://github.com/diodiogod/TTS-Audio-Suite/commit/fd40291c7a48e61bc33900d63932cd7e241c9415) | prepared |
