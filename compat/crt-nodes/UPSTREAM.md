# CRT-Nodes: upstream fix

Base commit: 6b8c97f59c30b0d04b49f40e1b666ae93c72a458 (version 2.26.2), the upstream default branch head. It is not the acceptance pin, 4fd8825a0a (version 2.24.0), but `js/YuE2_Music_Generator.js` is identical in both, so the patch applies to either. State: prepared.

## What breaks
**YuEMusicGenerator**: the node listens to the `executed` event, but it only stores the run output there and applies it in `onDrawForeground` (NC-01). A renderer that does not call `onDrawForeground` never applies it: after a run the player never loads the generated audio, the peak and RMS readouts stay at `--`, and the button never changes to "Generate Again". On frontend main d1983d5710, Nodes 2.0 is such a renderer.

Frontend #24558 calls the node draw hooks on Nodes 2.0, and with it the pinned pack passes unchanged. So this folder has no stand-in, only the patch.

## What the author should change
Apply the run output in the `executed` listener itself. The patch is `upstream.patch`: `js/YuE2_Music_Generator.js` calls `applyOutput(detail.output)` in the listener and drops the pending output and the `onDrawForeground` wrapper. The player is already a DOM widget, so nothing else changes. The output then no longer waits for a redraw on either renderer.

There are no SKIPs.

## Evidence
Playwright project `nodes2-acceptance-packs`, `packs.crt.spec.ts`, "YuE Music Generator loads its run output":

| Frontend | Pack | Classic | Nodes 2.0 |
|---|---|---|---|
| #24558 production build | pinned, unpatched | 1/1 pass | 1/1 pass |
| main d1983d5710 | patched upstream head | 1/1 pass | 1/1 pass |
| main d1983d5710 | unpatched upstream head | 1/1 pass | 0/1 pass (peak stays `--`) |
