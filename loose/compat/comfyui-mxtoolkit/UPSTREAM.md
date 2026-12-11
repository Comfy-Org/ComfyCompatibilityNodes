# ComfyUI-mxToolkit on Nodes 2.0

The patch is `upstream.patch`, against `7f7a0e5` (v0.9.92), and it applies with `git apply`. It has two commits, Seed and then Stop, both authored by Comfy Compatibility.

The old DOM-widget approach is kept for reference as `upstream.old-dom.patch`. It is superseded.

## Scope
| Control | Status | Mechanism |
|---|---|---|
| Seed | patched | `addTitleButton` + `onTitleButtonClick` |
| Stop | patched | `addTitleButton` + `onTitleButtonClick` |
| Slider, Slider 2D | on hold | no change; held by the coordinator pending a decision on the core slider |
| Reroute | skip | no change |

## What breaks on Nodes 2.0
Seed and Stop draw their own run button in the title bar from `onDrawForeground`, and hit-test it in `onMouseDown`.
- Nodes 2.0 renders the header in DOM, so the drawn button is invisible.
- A forwarded header click can still reach `onMouseDown`, but only if you click where the invisible button would be.

## What the patch changes
Only the frontend code changes. The Python and the node schema are unchanged.
- **Seed** (`js/Seed.js`):
  - The run button is a title button: `name: "mxSeed"`, label "New seed", `iconClass: "icon-[lucide--shuffle]"`, and classic text "▶".
  - Its click runs the existing `processSeed()`, which interrupts and queues according to the node's properties as before.
  - The hand-drawn title button and its title-area mouse handling are removed.
  - The seed history in the body (click a row to reuse a seed, click the first row to edit it) is unchanged. It still uses `onDrawForeground` and `onMouseDown`.
- **Stop** (`js/StopProc.js`):
  - The run button is a title button: `name: "mxStop"`, label "Queue prompt", `iconClass: "icon-[lucide--play]"`, and classic text "▶".
  - Its click calls `app.queuePrompt(0)` as before.
  - The hand-drawn button, `onMouseDown` and `onTmpMouseUp` are removed.
- **Both:** the handler chains the previous `onTitleButtonClick` and checks `button.name`.

## Frontend version dependence
- **Classic canvas:** has drawn title buttons and dispatched their clicks since frontend 1.25.
- **Nodes 2.0:** renders title buttons in the Vue header only with Comfy-Org/ComfyUI_frontend#24644, which isn't merged yet.
  - On a Nodes 2.0 frontend without #24644, the patched Seed and Stop have no visible button and no click target.
  - Ship the patch only once a frontend release with #24644 is the minimum, and set `comfyui-frontend-package` to that version.
- **Seed history on Nodes 2.0:** shown only with frontend #24558 (`onDrawForeground` on Vue nodes). Without it, the seed value isn't visible on Nodes 2.0.
- **Version gate:** while the installed mxToolkit is older than the first release with this patch, ComfyCompatibilityNodes offers to swap the nodes for `mxSeed (Compat)` and `mxStop (Compat)`. Set `fixed_in` to that release once it ships.

## Gaps compared with the classic original
- **Shift-click "+1" on Seed is lost.** `onTitleButtonClick(button, canvas)` gets no pointer event, so modifier keys aren't available.
- **Buttons don't work on collapsed nodes.** Litegraph skips title buttons on collapsed nodes; the original button worked collapsed.
- **No hover highlight.** The original changed the button colour on mouse-over.
- **Classic button looks and hits differently.**
  - Litegraph draws the button flush to the right edge, and its hit area is the width of its text.
  - The original drew a wider filled button. Tests that click its old coordinates miss.
- **Two quick clicks open the title editor on classic.** LGraphCanvas runs `processNodeDblClicked` before it checks title buttons. This is core behaviour.

## Seed's first click (not changed by the patch)
The first Seed click after a workflow loads re-runs the loaded seed, and a new seed comes from the second click. This is the original classic behaviour, from `processSeed`: `if (this.lastprocessed === null && this.configured) newSeed = this.history[0]`.

## Compat nodes
- **Python:** `compat_nodes.py` maps `mxSeed (Compat)` and `mxStop (Compat)` to Python delegates of `mxSeed` and `mxStop`.
- **Frontend:** `web/mxToolkit.js` holds copies of the patched `MXSeed` and `MXStop` classes. It attaches them in `onNodeCreated`, only for the two compat types. There are no global hooks.

## Tested
The frontend is `dist-24644` (#24644). Spec: `packs.dirk4MxOfficial.spec.ts`.
- **Patched originals:** Seed and Stop pass on classic and on Nodes 2.0.
  - Seed: the first click gives `{queuePrompt: 1, interrupt: 1}` and keeps seed 0. The second click gives 2/2, with a new seed in `properties.seed` and `X`.
  - Stop: one click gives `{queuePrompt: 1, interrupt: 0}`.
- **Compat nodes on a pristine mxToolkit:** the same 4 checks pass.
- **Pristine originals (negative control):** all 4 fail, because there is no title button.
