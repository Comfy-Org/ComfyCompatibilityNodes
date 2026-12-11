# Decisions: dragging a Vue node from a DOM widget that forwards to the canvas

Worktree: `/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-domdrag`, range `d1983d5710..d164dfc3a5`.

## Problem, in two sentences

On Nodes 2.0, pressing a VideoHelperSuite video preview and dragging does not move the node, although it does on classic. Two things stop the press: `WidgetDOM.vue` stops every pointer event in its subtree, and VHS hands the press to `LGraphCanvas.processMouseDown`, which in Vue mode declines a press on a node but still captures the pointer and stops the event.

## Evidence

- Contract survey of the 59 pinned packs: the only DOM widget that sets `onPointerDown` is VHS (`allowDragFromWidget`, used on its video previews), and it uses it only to make the widget a drag handle. No core DOM widget defines `onPointerDown`. The only core implementation, `ImagePreviewWidget`, is a canvas widget that never mounts in `WidgetDOM`.
- Many packs call the canvas mouse callbacks from DOM (WAS and others). So the canvas rule has to be narrow and keyed on what the canvas already does, not on who sent the event.
- Acceptance: `packs.videohelpersuite.spec.ts` "dragging the video preview moves the node" fails on main on Nodes 2.0 and passes on both renderers with this change, with VHS unchanged.

## Shape

Two layered commits.

1. `WidgetDOM.vue` stops pointer events only when the DOM widget has no `onPointerDown`. On classic, a DOM widget whose element hands its presses to the canvas takes part in the canvas gesture through `onPointerDown`, and VHS's callback uses that to start the node drag. On Vue nodes the node gesture is the Vue node's own handler, so presses inside such a widget must reach it.
2. In Vue mode, the canvas does not capture or stop a press it declines, and does not stop a release when it holds no press.
   - The decline already exists: the primary-button `'node'` target does nothing in Vue mode. That branch now returns `'declined'` from `_processPrimaryButton` (the check moves out of `_processNodeClick`, its only caller). `processMouseDown` then calls `pointer.reset()`, which releases the capture, and does not stop the event. Everything else it did for the press is unchanged: `preventDefault`, the `onMouseDown` hook, the drag and click bookkeeping and `graph.change()`.
   - The release uses the same fact: in Vue mode, `processMouseUp` still processes a release when the canvas holds no press, as on base, and only skips the final `stopPropagation`. So the release of a declined press reaches the Vue node wherever it lands, including off the node's stored bounds, which lag the pointer during a Vue drag, and the release cleanup (a capturing node's `onMouseUp`, the drag flags, `graph.change()`) still runs.
   - No "is the target the canvas element" test. Of core's own forwards, only two can reach the declined branch (`useNodePointerInteractions` with node interaction off over overlapping nodes, and `SubgraphIoPanel.forwardUnlessOnButton`), and the canvas did nothing with those presses before either.

## Owner of each fact

- Whether a press on a node belongs to the canvas in Vue mode: the existing `'node'` branch of `_processPrimaryButton`. Nothing duplicates it.
- Whether the canvas holds a press: `CanvasPointer.isDown`.
- Whether a DOM widget is a drag handle on Vue nodes: the presence of the widget's `onPointerDown`. Nodes 2.0 never calls a DOM widget's `onPointerDown`, on base or now (only legacy canvas widgets reach it, through `processWidgetClick`), so its presence is the signal. On classic it is called only when the pack forwards a press to the canvas, and its return value matters there. The presence check is broader than that, which is acceptable because the only DOM widget in the corpus that sets it is the VHS drag handle.

## What is left out

- No new fields or methods on `LGraphCanvas`, and no new exports.
- No change to middle-button or context-menu presses, or to classic. A Vue-mode release with no canvas press is no longer stopped for any button; it is still processed.
- No VHS patch: VHS works unchanged.
- No handling of `pointermove` on the canvas: it does not stop propagation for these moves, and the drag passes without it.

## litegraph change

This change touches `src/lib/litegraph/src/LGraphCanvas.ts`: about 10 lines, in two private methods plus the press and release handlers, and it drops two comments in `_processPrimaryButton`. It needs Alex's or Christian's agreement, so the PR stays a draft until then.

## Tests

- `WidgetDOM.test.ts`: pointer events from a widget with `onPointerDown` reach the document; without it they do not (positive control). The first case fails on base.
- `LGraphCanvas.gesture.test.ts`, "press an extension forwards from DOM over a node": a node element holds a widget element whose listeners call `processMouseDown`/`processMouseUp`, as VHS does.
  - Table over Vue primary, Vue middle and classic primary: whether the canvas holds the press and the pointer capture, that the press is still default-prevented and still calls `canvas.onMouseDown`, which events reach the node, and the selection.
  - The release of a declined press reaches the node off its bounds; a release with no canvas press still reaches the node capturing input (`onMouseUp`), and a later hover is not reported as dragging.
  - Controls: a classic release the canvas holds no press for is still stopped; a press the canvas takes on empty canvas keeps its release over a node; a Vue context-menu forward still selects the node and stops there.
  - Mutations, each caught: unconditional release `stopPropagation`; `holdsPress` without `isDown`; the round 2 early-return guard; `isDown = false` instead of `reset()`; unconditional press `stopPropagation`; early return after the decline.
- e2e `domWidgetDrag.spec.ts`: a core node with a DOM widget that sets `onPointerDown` and forwards to the canvas like VHS drags the node (0 px on base). A DOM widget without `onPointerDown` (textarea) keeps its drags.
- Acceptance: the VHS drag row, VHS unchanged, on both renderers.

## Round 1 answers with evidence

- Undo after a preview drag (outside-in suspicion): measured in the browser on the fix build with VHS. The change tracker's recorded state holds the final position after a preview drag, with and without snap-on-release (Shift), the same as a title drag. With snap there is one extra undo entry, the unsnapped intermediate state. That comes from the change tracker's `processMouseUp` wrapper, which VHS's forward reaches before the Vue node's `endDrag`. The wrapper is outside this change, and the drag did not work at all before it.
- `'declined' | undefined` rather than a boolean: `_processPrimaryButton` has many early returns. A literal marks the one outcome the caller acts on without adding `return false` to each of them.
- `findDOMWidget()` on each pointer event in WidgetDOM: one `widgets.find` on the node's own widget list, the same lookup that mounting uses. The hook can change without reactivity, so a `computed` cannot hold it.

## Round 2 answers with evidence

- Drag bookkeeping after a declined press (outside-in REVIEW-3/4): fixed in round 2 by `last_mouse_dragging = !declined`, then superseded in round 3: the release is processed again, so it clears the flag as on base. The hover test still passes.
- `last_click_position` stays set after a declined press. Nothing in the app reads it, and a classic click already leaves it set: `processMouseUp` returns on `isClick` before clearing it. Clearing it here would make Vue mode differ from classic for no reader.

## Round 3 answers with evidence

- The early-return release guard skipped all release cleanup (outside-in F1): a node capturing input, such as an mxToolkit slider released off the node, never got `onMouseUp`. Now the release is processed in full and only the stop depends on `holdsPress = pointer.isDown || !LiteGraph.vueNodesMode`. Test "a release the canvas holds no press for still reaches the node capturing input" fails with the round 2 guard. Gesture file 113/113. This also removes the `_finishDragZoom` ordering question (F3) and the pinch case.
- `onPointerDown` wording (F2): corrected to "a DOM widget's `onPointerDown`" in commit 1 and here.
- F4 and F5 wording: corrected in commit 2 and here.

## Decided

- The rule wording and the canvas shape (DIRK, 8 Dec).
- Dragging from a DOM widget is opt-in through `onPointerDown`, not a new API.
