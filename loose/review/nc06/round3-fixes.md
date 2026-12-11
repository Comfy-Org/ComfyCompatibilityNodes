# Round 3 fix report (fixes at d164dfc3a5; round 3 was at 7ba84cbd6b)

Fix diff: `git diff 7ba84cbd6b d164dfc3a5` in `/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-domdrag`. Both commits were rebuilt (local, unpushed): commit 1's tree is unchanged, only its message; commit 2's code changed.

- **OI-F1 (Major), fixed with the reviewer's suggested shape.** `processMouseUp` no longer returns early. It computes `holdsPress = pointer.isDown || !LiteGraph.vueNodesMode`, processes the release in full as on base, and only the final `stopPropagation` depends on `holdsPress`. `last_mouse_dragging` is back to `true` on the press (the release clears it again). New test: "Vue nodes: a release the canvas holds no press for still reaches the node capturing input" (the mxToolkit slider case, R3-1); fails with the round 2 early return. Gesture file 113/113. Mutations caught: always stop the release; `holdsPress` without `isDown`.
- **OI-F3 (Minor), moot.** No early return, so the guard's position relative to `_finishDragZoom()` no longer matters. R3-2 (pinch) and R3-3 (drag zoom) pass on base and now; not added, since neither exercises this change any more.
- **OI-F2 (Minor), fixed.** Commit 1, DECISIONS and PR body say "Nodes 2.0 never calls a DOM widget's onPointerDown".
- **OI-F4, OI-F5 (nits), fixed.** Commit 2 names the two core forwards that can reach the declined branch and says they were no-ops before too; it no longer claims releases are unchanged for every button.
- **OI-F6 (nit), kept.** The e2e handle is the minimal forwarder; VHS's capture listeners, moves and preventDefault are covered by the VHS acceptance row.
- **OI-F7, OI-F8 (suspicions, no effect), no change.**
- **Confirming reviewer nits:** the pinch case (`last_mouse_dragging` left `true`) is gone with the full release processing. The mouse+pen case is unchanged and negligible.
