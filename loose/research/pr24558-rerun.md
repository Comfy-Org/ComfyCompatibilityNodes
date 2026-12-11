# DIRK4 NC-01 rows rerun on #24558

**Setup**
- **Builds:**
  - #24558 (`fix/vue-node-foreground-overlay`) at head `7be9333c89`, built to `work/dist-24558`, backend 18720.
  - Main baseline `work/dist-prod`, backend 18727 (now stopped).
- **Pack sources:** pristine for every pack. rgthree is `work/rgthree-pristine`; VHS, mx and deno are `work/pristine-*` worktrees at their pins; Impact-Pack, Impact-Subpack and Easy-Use are clean clones.
- **Specs:** acceptance worktree `dirk-dirk4-acceptance` at d0052fb2ff.
- **Survey data:** `work/survey-{main,pr24558}/layout/data/*.json`. Findings were computed with the reporter's own `layoutFindings` (`scripts/findings.ts`), output in `work/findings-{main,pr24558}/*.txt`.

**Survey caveat:** `drawingMissing` is only raised when `nodes2.drawCalls === 0`. On #24558 every pack hook runs (`drawCalls=1`), so that finding disappears whether or not the drawing is actually visible. Judge visibility by `found` (classic pixels matched on Nodes 2.0) and the screenshots.

## Results

| Row | Main build | #24558 | Reason / evidence |
| --- | --- | --- | --- |
| rgthree Reroute label, `packs.rgthree.spec.ts` (pristine pack, direct `properties.showLabel =`) | FAIL (Nodes 2.0), classic PASS | **PASS** on both renderers | The overlay redraws every frame, so the direct property write is picked up and no patch is needed. Evidence: `evidence/overlay-rgthree-nodes2-{main,pr24558}.png`. The label sits lower than on classic because the Vue Reroute is taller and its slots are on top; it is readable. |
| rgthree Mute / Bypass Relay mapping, same spec | FAIL (Nodes 2.0), classic PASS | **PASS** on both | Same screenshot. Text is drawn at the node bottom as on classic. |
| deno DenoResolutionSetup size preview (survey) | drawingMissing: 93 of 74057 px | Drawn: 73892 of 74057 px found | `evidence/overlay-deno-nodes2-pr24558.png` vs `-main.png`. **Caveat:** the card is placed from `last_y`, which is null on Vue (NC-08). It falls back to an index-based y, so it covers the `divisible_by`, `resize_method` and `interpolation` widgets (visible on main, hidden under the card on #24558). The drawing passes, but the layout is wrong. A patch should move the preview into a DOM widget or preview zone (#24640) rather than place it from `last_y`. |
| deno "Resize Box crop position moves when the crop box is dragged" (`packs.deno.spec.ts`) | FAIL (Nodes 2.0): crop preview has 0 px | **PASS** on both | The crop drag works on #24558. |
| Impact-Subpack UltralyticsDetectorProvider red cross (survey plus my probe) | FAIL: 0 red px on Nodes 2.0 | **PASS**: 84 red px, the same as classic | The cross centre (520, 200) sits at the SEGM_DETECTOR output dot. `evidence/overlay-impact-nodes2-pr24558.png`. The survey `found` is 581 of 2137, but most of the 2137 px are other differences; the cross itself matches. The row tracks #24558; no patch needed. |
| mxSlider (survey plus `packs.mxToolkit.spec.ts`) | Not drawn; drag doesn't commit | Drawn (48 of 232 px found); **drag still FAILS** with "Xi/Xf committed by onMouseUp" | The click reaches the node (property value changes and it repaints), but `widgets Xi/Xf` aren't committed because onMouseUp isn't delivered (NC-02). A clickable control, so it needs a core-widget patch (#23187). |
| mxSlider2D | Not drawn; drag doesn't commit | Drawn (22017 of 22025 px); **drag still FAILS** with "Xi/Yi committed by onMouseUp" | Same as mxSlider. API gap (no 2D control). |
| mxSeed | Click handled (queue and interrupt called), not drawn; FAIL "new seed not 0" | Drawn (21 of 21 px); click handled; **FAIL "new seed not 0"** | Fails identically on classic. This is the known first-click quirk (`Seed.js` line 89 re-runs the loaded seed), not a renderer issue. #24644 title button / #24789. |
| mxStop | FAIL "pause button drawn in the title bar" (click did queue) | **PASS** on Nodes 2.0 | Drawn and clickable on #24558. It is still a hit-tested canvas title button; the official route is #24644. |
| mxReroute | FAIL (NC-13 layout) | FAIL | Out of scope: SKIP decided. |
| Easy-Use imageChooser (survey) | "Control hidden" | "Control hidden" (unchanged) | No foreground drawing involved; NC-08 / FRONT-4444 needs its own fix. |

## VHS
VHS was one of the four remaining packs. All 18 surveyed types:

- **Types:** VHS_LoadVideo, VideoCombine, LoadVideoFFmpeg, LoadAudioUpload, BatchManager, LoadAudio, LoadImagePath, LoadImages, LoadImagesPath, LoadVideoFFmpegPath, LoadVideoPath, SelectLatest, VideoInfo, SelectEveryNthImage, GetImageCount, VideoInfoLoaded, SelectImages and DuplicateImages.
- **Main:** every type has `drawingMissing` (78–82 px, the "?" help icon).
- **#24558:** the finding disappears only because `drawCalls=1`. `found=0` on every type, so the "?" is still not visible.
  - VideoInfo, GetImageCount and VideoInfoLoaded become "NO FINDINGS" for that reason alone.
  - The other types still have `tooBig` (VideoCombine 268→422, LoadImagePath 156→314, LoadImagesPath 200→358, and LoadVideoFFmpegPath 292→450, new on #24558) and `comparisonUnavailable`.
- **Verdict: FAIL in substance.** The "?" is clickable and drawn in the title area, so it goes to #24644 (`addTitleButton`).

Full lines are in `work/findings-*/ComfyUI-VideoHelperSuite.txt`.

## Surprises
- The survey `drawingMissing` rule turns green for any pack once the hook is called (`drawCalls>0`). That includes VHS, where nothing visible appears. ERIC's page would show false greens on #24558 unless the rule also checks `found`.
- Deno's preview draws but covers three widgets (`last_y` is null on Vue).
- No classic regressions: every classic variant passed on #24558 wherever it passed on main.

## Backends
- 18727: stopped.
- 18720 (#24558): left running for VHS reuse.
