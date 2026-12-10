# TTS-Audio-Suite: upstream fix

Base commit: fd40291c7a48e61bc33900d63932cd7e241c9415 (upstream default branch, version 6.0.0). State: prepared.

The acceptance suite pins 30c0130da6dc51c9bdd53a3e482910b2bbfb197c (version 5.11.5). The two files the patch touches, `web/omnivoice_instruction_builder_shared.js` and `web/asr_srt_advanced_options_panel_compact.js`, are identical in both commits, so the patch applies to the pin too.

## What breaks on Nodes 2.0
Both panels are DOM widgets sized by classic-canvas tricks that Nodes 2.0 does not use (NC-14).

- **OmniVoiceInstructionBuilderNode** (📐 Visual Tag Builder): the panel's height is computed from `widget.last_y` in a `draw` override, with `computeSize` and `getHeight` overrides and an `options.minNodeSize` hack. Nodes 2.0 never calls `draw` and does not set `last_y`, so the panel is drawn about 60 px too high, over the title bar and the `string` output label.
- **SRTAdvancedOptionsNode** (🔧 SRT Advanced Options): the panel is an 8 px DOM widget with `overflow: visible`, followed by a fake `srt_panel_spacer` widget that reserves the space the panel overflows into. On Nodes 2.0 the panel is drawn far above its row, over and outside the node, so its presets and sections cannot be clicked where they appear. The node below is empty.

## What the author should change
Give each panel a row of the right height through the DOM widget options, and drop the tricks. The patch is `upstream.patch`:

- `omnivoice_instruction_builder_shared.js`: the `last_y`, `computeSize`, `getHeight` and `minNodeSize` code is removed. The panel keeps `getMinHeight: 392` and fills its row (`height: 100%`, `min-height: 392px`), so it grows with the node.
- `asr_srt_advanced_options_panel_compact.js`: the spacer widget is removed. `getMinHeight` and `getMaxHeight` return the panel's measured content height, and the element fills its row with `overflow: hidden`.

## SKIPs
None.

## Compat nodes
`OmniVoiceInstructionBuilderNode (Compat)` and `SRTAdvancedOptionsNode (Compat)` run the original Python nodes. Their code in `web/tts_audio_suite/` is the patched panels and the SRT preset handling, derived from the pack (MIT, see `web/tts_audio_suite/LICENSE`), and acts only on the compat types. The prototype-page exports of the Visual Tag Builder are left out.

## Evidence
Frontend main d1983d5710. `compat.ttp_tts.spec.ts` checks that each panel stays inside the node below the title, covers no other widget, that its visible controls are not under anything, and that a panel control works: **CN** sets `accent` to `chinese accent`, and the **TTS-Ready Mode** switch sets `tts_ready_mode`. With `NC14_ORIGINAL_TYPES=1` it runs the same checks on the original types.

| Setup | Visual Tag Builder | SRT Advanced Options |
|---|---|---|
| Pinned original + compat nodes (`compat.ttp_tts.spec.ts`) | classic 2/2, Nodes 2.0 2/2 | classic 2/2, Nodes 2.0 2/2 |
| Upstream head + `upstream.patch`, no compat pack (`compat.ttp_tts.spec.ts` on the original types) | classic 2/2, Nodes 2.0 2/2 | classic 2/2, Nodes 2.0 2/2 |
| Upstream head + `upstream.patch`, no compat pack (layout survey rows) | No size or cover findings. Left: one probe click at 90% of the row, which sets `chinese accent` on both renderers; on Nodes 2.0 the earlier probes at 30% and 50% had also hit **Elderly** and **Very High**, so the recorded state differs. | No findings. |
| Upstream head, unpatched (`compat.ttp_tts.spec.ts` on the original types) | classic 2/2, Nodes 2.0 1/2: the panel starts 8 px below the node's top edge, over the title. Its buttons still work. | classic 1/2: the panel lies over `srt_panel_spacer`, which is its purpose. Nodes 2.0 0/2: the panel starts 370 px above the node, and the switch cannot be clicked. |
| Upstream head, unpatched (layout survey rows) | The panel does not respond on Nodes 2.0 at the probe point where classic sets an accent. | The `srt_panel_spacer` row does not respond on Nodes 2.0 at any of the five probe points. |
