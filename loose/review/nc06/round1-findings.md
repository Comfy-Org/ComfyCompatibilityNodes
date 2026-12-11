# Round 1 findings (reviewed at ea6c98aa31)

## Outside-in reviewer

- **OI-F1 Major.** `LGraphCanvas.ts` release guard keyed on `graph.getNodeOnPos`, a second hit test that disagrees with the press's `getNodeOrSlotOwnerOnPos`. A release outside the node's litegraph bounds after a declined press is processed in full and stopped, so the Vue node never gets `pointerup` and `endDrag` is skipped. The node-position condition was untested (mutation removing it survived).
- **OI-F2 Major.** The declined early return in `processMouseDown` also skipped `preventDefault`, the public `canvas.onMouseDown` hook, the `last_mouse`/`last_mouseclick` bookkeeping and `graph.change()`, undocumented and untested.
- **OI-F3 Minor.** "Releases the capture" not proven: replacing `pointer.reset()` with `pointer.isDown = false` survived. Suggested a `hasPointerCapture` test with a classic control.
- **OI-F4 Minor.** Commit messages untrue: commit 1 misstated the `onPointerDown` contract; commit 2 omitted what OI-F2 lists and said "primary release" though the guard checks pointer primacy, not button 0.
- **OI-F5 Minor.** Two comments left in the modified `_processPrimaryButton` (`// Multi-select drag rectangle`, `// clone node ALT dragging`).
- Nits: duplicated 10-line block in the e2e spec; `keepPointerInWidget` name fits only half the time; `'declined' | undefined` vs boolean; table titles read as the opposite of what they assert.
- (d): treating any `onPointerDown` as "drag handle" is broader than the JSDoc contract.
- Suspicion: undo for a VHS preview drag may miss the final move and snap, because VHS's `preventDefault` on pointerdown suppresses the window `mouseup` the change tracker listens to.

## Inside-out reviewer

- **IO-F1 Major.** Same defect as OI-F1: the release guard decides by position, not by whether the canvas holds a press; the stored position lags the pointer during a Vue drag, so a quick drag can lose its release (`cancelDrag`, last frame lost, no snap). Two parts of the guard untested (removing `getNodeOnPos`, removing `vueNodesMode`).
- **IO-F2 Major.** Commit 1's message is false about classic: `onPointerDown` does not make a widget a drag handle by itself; classic calls it only when the pack forwards a press, and a `false` return means "not handled". WidgetDOM only checks that the hook exists.
- **IO-F3 Minor.** e2e spec duplicates the locate/box/drag block.
- **IO-F4 Nit.** "primary release" wording vs a guard that does not check `e.button`.
- **IO-F5 Nit.** Table titles; `for` loops in the WidgetDOM test body; the two old comments.
- **IO-F6 Nit.** `findDOMWidget()` on every pointer move, unmeasured.
- (d): presence check broader than classic's call-and-check-return contract.
