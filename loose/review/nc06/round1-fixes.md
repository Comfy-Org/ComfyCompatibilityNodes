# Round 1 fix report (fixes at 2731e1e8a7; round 1 was at ea6c98aa31)

Fix diff: `git diff ea6c98aa31 2731e1e8a7` in the worktree. History was rebuilt (both commits are local and unpushed), so `ea6c98aa31` is no longer on the branch but is still in the object store.

- **OI-F1 / IO-F1 (Major), fixed.** The release guard is now `if (LiteGraph.vueNodesMode && !pointer.isDown) return`, placed right after `_finishDragZoom()`. No position test. Tests: "Vue nodes: the release of a declined press reaches the node off its bounds"; controls "classic: a release the canvas holds no press for is still stopped" and "Vue nodes: a press the canvas takes keeps its release over a node". Mutations caught: no guard; guard without `vueNodesMode`; guard bounded by `getNodeOnPos`.
- **OI-F2 (Major), fixed.** No early return: a declined press resets the pointer and only skips `stopPropagation` (`let declined` flag; keying the stop on `pointer.isDown` was rejected by `no-unnecessary-condition`, because TypeScript narrows `pointer.isDown` to `true` after the earlier assignment). The table test asserts `press.defaultPrevented` and that `canvas.onMouseDown` is called once in every row. Mutation "early return after the decline" is caught.
- **OI-F3 (Minor), fixed.** The table asserts `canvas.canvas.hasPointerCapture(1)` equals "the canvas holds the press" (false for the Vue primary row, true for the middle and classic rows). Mutation `isDown = false` instead of `reset()` is caught.
- **OI-F4 / IO-F2 (Minor / Major), fixed.** Both commit messages rewritten. Commit 1 now says classic calls `onPointerDown` when the widget forwards its presses and VHS's callback starts the drag; Nodes 2.0 never calls it, so WidgetDOM uses its presence. Commit 2 lists what still runs for a declined press and describes the release guard as "a release when the canvas holds no press" (no button claim).
- **OI-F5 (Minor), fixed.** Both comments deleted.
- **IO-F3 (Minor), fixed.** e2e block extracted to a local `dragNodeFromWidget(comfyPage, widget)` returning the screen-space delta.
- **Nits:** `keepPointerInWidget` renamed `stopUnlessDragHandle`; table titles now read "$press: the canvas holds the press: $canvasHoldsPress". Kept: `'declined' | undefined` (answered in DECISIONS), `findDOMWidget()` per event (answered in DECISIONS), `for` loops in the WidgetDOM test (they iterate the event types under test).
- **(d) presence check:** recorded in DECISIONS under "Owner of each fact".
- **Undo suspicion:** measured in the browser; answered in DECISIONS "Round 1 answers with evidence".
