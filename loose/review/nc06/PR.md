## Summary

On Nodes 2.0, dragging a VideoHelperSuite video preview didn't move its node. It does now, as on classic, with VideoHelperSuite unchanged. Two layered commits:

1. `WidgetDOM` stops pointer events only for DOM widgets without `onPointerDown`. On classic, a DOM widget that hands its presses to the canvas takes part in the canvas gesture through `onPointerDown`; VideoHelperSuite's callback uses that to start the node drag. Nodes 2.0 never calls a DOM widget's `onPointerDown`, so its presence is the signal. Across the 59 pinned custom-node packs, only VideoHelperSuite sets it on a DOM widget, and only on its video previews to make them drag handles. No core DOM widget sets it.
2. In Vue mode, the canvas doesn't capture or stop a press it declines (a primary press on a node), and doesn't stop a release when it holds no press. VideoHelperSuite hands its preview presses to `app.canvas._mousedown_callback`. The canvas declined them but still captured the pointer and stopped the event, so the Vue node never saw the press. The decline is the existing Vue-mode `'node'` branch of `_processPrimaryButton`; everything else the canvas does for the press and its release (`preventDefault`, the `onMouseDown` hook, a capturing node's `onMouseUp`, bookkeeping) is unchanged. The two core forwards that can reach it (node interaction off over overlapping nodes, and the subgraph IO panel) did nothing there before either.

The second commit touches `src/lib/litegraph` (two private methods and the press and release handlers in `LGraphCanvas`, with no new fields or methods), so it needs Alex's or Christian's agreement. This PR stays a draft until a maintainer has reviewed it.

Linear: FRONT-4445

## Verification

- Unit tests, each checked to fail without its commit:
  - `WidgetDOM.test.ts`: pointer events from a widget with `onPointerDown` pass on; a widget without it keeps them.
  - `LGraphCanvas.gesture.test.ts`: a primary press and release forwarded from a DOM element over a node reach the node element in Vue mode, with no pointer capture left on the canvas, and the release still reaches it when it lands off the node's bounds. A release with no canvas press still calls the capturing node's `onMouseUp`. The press is still default-prevented and still calls `canvas.onMouseDown`, and a later hover is not reported as dragging. Controls: Vue middle button, Vue context menu (still selects the node) and classic primary are still taken and stopped; a classic stray release is still stopped; a press the canvas takes keeps its release.
- e2e `domWidgetDrag.spec.ts`:
  - A core node's DOM widget that sets `onPointerDown` and forwards to the canvas the way VideoHelperSuite does now drags the node (0 px on main).
  - A textarea DOM widget still keeps its drags.
- Acceptance: VideoHelperSuite "dragging the video preview moves the node" passes on classic and Nodes 2.0 with the pack unchanged (fails on main on Nodes 2.0).

## Pre-mortem

- **"Why not patch VideoHelperSuite?"** The pack uses the existing contract, `onPointerDown` plus the canvas mouse callbacks, which works on classic. The fix belongs where Nodes 2.0 breaks that contract, and it needs no pack release.
- **"Many packs call the canvas mouse callbacks from DOM. Does this change them?"** Only for a primary press on a node in Vue mode, which the canvas already ignored. Before, it also swallowed the event; now it lets the event go on to the node. Middle button, right click, empty canvas and classic are unchanged, and tests cover each.
- **"Why still process a release the canvas holds no press for?"** Base processes every release, and some state waits for it: a node capturing input (mxToolkit's sliders) gets `onMouseUp` there. So only the final `stopPropagation` changes, and only in Vue mode with no canvas press. Two narrower rules were tried first and lost releases: a node-position guard (a node's stored bounds lag the pointer during a Vue drag) and an early return (skipped that cleanup).
- **"Does undo still record the drag?"** Measured with VideoHelperSuite: the recorded state has the final position after a preview drag, with and without snap-on-release. With snap there is one extra undo entry (the unsnapped state), from the change tracker's `processMouseUp` wrapper, which the forward reaches before the Vue node's `endDrag`.
- **"Why `'declined'` instead of a boolean?"** `_processPrimaryButton` has many early returns. A literal marks the one outcome the caller acts on without adding a `return false` to every other path.
