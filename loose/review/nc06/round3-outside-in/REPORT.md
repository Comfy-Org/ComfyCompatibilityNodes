# Round 3 outside-in review (at 7ba84cbd6b), saved by the author from the reviewer's returned summary

Counts: contract/architecture 1 major; correctness 2 nits (suspicions); proof 1 minor, 2 nits; truth 1 minor, 2 nits.

- F1 Major (reproduced): LGraphCanvas.ts:4238 early return skips all release cleanup (node_over / node_capturing_input onMouseUp, last_mouse_dragging, last_click_position, block_click, selected_group, isDragging, graph.change). mxSlider/Slider2D on Nodes 2.0 (captureInput via useNodeMouseCallbacks; holdCanvasPointerUntilRelease clears isDown before the canvas sees pointerup) released off the node: onMouseUp never runs, value not committed before the change tracker captures. Pinch/lost capture leaves last_mouse_dragging true. Repro patches/repro-release-guard.patch (R3-1, R3-2 fail at head, pass with base; R3-3 control). Suggested patches/alt-keep-release-cleanup.patch: keep full release processing, only the final stopPropagation depends on holdsPress = pointer.isDown || !vueNodesMode; revert last_mouse_dragging to true. 115/115.
- F2 Minor: "Nodes 2.0 never calls onPointerDown" is false for WidgetLegacy (processWidgetClick, LGraphCanvas.ts:3440); true only for WidgetDOM. Commit 1 and DECISIONS.
- F3 Minor: no test pins the guard after _finishDragZoom(); moving it above survives. R3-3 catches it.
- F4 nit: "Core's own forwards never reach the declined branch" too broad (useNodePointerInteractions with interaction off + overlap; SubgraphIoPanel.forwardUnlessOnButton). No-ops either way.
- F5 nit: "Middle button, context menu and classic are unchanged" holds for presses only.
- F6 nit: e2e handle uses bubble listeners, no pointermove, no preventDefault; VHS uses capture and both.
- F7, F8 suspicions, no effect.
- Not checked: browser, typecheck, knip.
