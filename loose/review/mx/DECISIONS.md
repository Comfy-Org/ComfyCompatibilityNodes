# Decision notes: mxToolkit Seed and Stop title-button patch

There are two deliverables for Max Smirnov's ComfyUI-mxToolkit. Neither has been sent anywhere.
- `compat/comfyui-mxtoolkit/upstream.patch`, against main 7f7a0e5 (v0.9.92). It has two commits, Seed and then Stop.
- Lean compat nodes `mxSeed (Compat)` and `mxStop (Compat)`: `compat_nodes.py` and `web/mxToolkit.js`.

## Requirement
Seed and Stop draw a run button in the node's title bar.
- **Seed:** clicking it picks a new seed, then interrupts and queues according to the node's properties.
- **Stop:** clicking it queues the workflow.
- **Nodes 2.0** (Vue-rendered nodes) renders the header in DOM, so the drawn button is invisible there. A click on that spot is forwarded to `onMouseDown`, so the button works only if you know where it is.

Scope, set by the coordinator:
- Keep only the failing behaviour, the button click. Add no new features.
- Sliders are on hold and unchanged. mxReroute is skipped.

## Mechanism (the official one)
The official mechanism is `node.addTitleButton({name, text, label, iconClass})` plus `node.onTitleButtonClick(button, canvas)`. This is the same API used for the KJNodes and VHS help "?" patches.
- **Classic canvas:** litegraph draws `text` and dispatches clicks.
- **Nodes 2.0:** frontend PR Comfy-Org/ComfyUI_frontend#24644 renders `iconClass` in the Vue header. `label` is the button's accessible name and tooltip.

## Choices
- **Icons:**
  - Seed uses `icon-[lucide--shuffle]`, the frontend's own randomize icon for value controls.
  - Stop uses `icon-[lucide--play]`, because the button queues.
  - Both icons already ship in the frontend's CSS, and packs can't add Tailwind icon classes.
- **Classic text:** "▶" on both, matching the triangle that Seed drew before. Stop's idle look used to be a pause glyph. A play glyph describes the click (queue) better, and a single text glyph keeps the hit area small and predictable.
- **Handler shape:** each class saves the previous `onTitleButtonClick`, calls it first, then checks `button.name`.
  - That matches how the pack already wraps `onConfigure`/`onGraphConfigured` on the instance, rather than pulling in a helper.
  - The base `LGraphNode.prototype.onTitleButtonClick` dispatches a canvas event, so calling it first is harmless.
- **What was removed:** only the hand-drawn title button, its title-area hit tests, and Stop's now-unused `onTmpMouseUp`.
  - Seed's `onMouseDown` now returns early for every title-area click, because the title button owns that area.
  - Its body handling (the history rows) is unchanged.
- **Seed history:** kept, because it already works on classic.
  - It still draws in `onDrawForeground` and uses the forwarded `onMouseDown`.
  - On Nodes 2.0 it is visible only with frontend #24558. This patch doesn't move it, because that would be a new feature.
- **Shift+click "+1":** dropped, because `onTitleButtonClick` receives no pointer event. Listed as a gap rather than worked around with a global key listener.
- **Seed's first click re-runs the loaded seed:** that is the original `processSeed` behaviour on classic, so it is left unchanged.
- **Compat JS:** one file holding copies of the two patched classes.
  - It registers an extension that wraps `onNodeCreated` for `mxSeed (Compat)` and `mxStop (Compat)` only.
  - It has no global hooks and doesn't subclass other packs' classes.
  - The Python side delegates to the original nodes, as before.
  - The slider compat entries were removed, because the sliders are on hold.

## Version dependence
- **On a Nodes 2.0 frontend without #24644:** the patched buttons aren't shown.
  - The pristine pack's invisible-but-clickable spot is gone too, because the title-area hit test was removed.
  - Ship the patch only once a frontend release with #24644 is the minimum. This is recorded in UPSTREAM.md.

## Gaps
- No Shift+click "+1" on Seed.
- No button on collapsed nodes: litegraph skips title buttons when a node is collapsed.
- No hover highlight.
- **Classic hit area:** it is now the "▶" text width, flush right, instead of the old wider filled rectangle.
- **Double click:** two quick clicks on classic open the title editor, because LGraphCanvas checks for a double-click before it checks title buttons. This is core behaviour.

## Evidence
The frontend is `dist-24644`, built from #24644. Spec: `packs.dirk4MxOfficial.spec.ts`. Screenshots: `evidence/mx-official-*.png`.
- **Patched originals** (port 18740): Seed and Stop pass on classic and on Nodes 2.0.
- **Compat nodes on a pristine pack** (port 18741): Seed and Stop pass on both renderers.
- **Pristine originals (negative control):** all 4 fail, because there is no title button.
- **Original `packs.mxToolkit.spec.ts`:** written against the pristine pack's drawn button, so it doesn't fit the patch.
  - **Classic:** it clicks the old drawn-button coordinates, which miss the new hit area (0 calls). The seed-pixel check paints `boxcolor`, which title buttons don't use.
  - **Nodes 2.0:** the click lands and queues. The Seed check then fails on "new seed after the first click" (see first-click note), and the Stop check finds 0 drawn-icon pixels because the header is DOM.
  - **Pristine:** classic Stop passes. Seed fails on the first-click rule on both renderers, and Nodes 2.0 Stop fails on the pixel check.
