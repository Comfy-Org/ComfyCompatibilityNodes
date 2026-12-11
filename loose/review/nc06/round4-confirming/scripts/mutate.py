import sys, pathlib
root = pathlib.Path(sys.argv[1])
name = sys.argv[2]
C = root / 'src/lib/litegraph/src/LGraphCanvas.ts'
W = root / 'src/renderer/extensions/vueNodes/widgets/components/WidgetDOM.vue'
HOLDS = "    const holdsPress = pointer.isDown || !LiteGraph.vueNodesMode\n"
RSTOP = "    if (holdsPress) e.stopPropagation()\n    e.preventDefault()\n    return\n  }\n"
DZ = "    this._finishDragZoom()\n"
M = {
  # release side
  'rel-always-stop': [(C, RSTOP, RSTOP.replace("if (holdsPress) ", ""))],
  'rel-never-stop': [(C, RSTOP, RSTOP.replace("    if (holdsPress) e.stopPropagation()\n", ""))],
  'holds-no-isDown': [(C, HOLDS, "    const holdsPress = !LiteGraph.vueNodesMode\n")],
  'holds-no-vueNodesMode': [(C, HOLDS, "    const holdsPress = pointer.isDown\n")],
  'holds-after-up': [(C, HOLDS, ""), (C, "    const isClick = pointer.up(e)\n", "    const isClick = pointer.up(e)\n" + HOLDS)],
  'early-return-r2r3': [(C, HOLDS, "    if (LiteGraph.vueNodesMode && !pointer.isDown) return\n" + HOLDS)],
  'early-return-above-dragzoom': [(C, DZ + HOLDS, "    if (LiteGraph.vueNodesMode && !pointer.isDown) return\n" + DZ + HOLDS)],
  'exact-round3-release': [(C, HOLDS, "    if (LiteGraph.vueNodesMode && !pointer.isDown) return\n"), (C, RSTOP, RSTOP.replace("if (holdsPress) ", "")), (C, "    this.last_mouse_dragging = true\n", "    this.last_mouse_dragging = !declined\n")],
  'click-branch-holds': [(C, "      graph.change()\n\n      e.stopPropagation()\n      e.preventDefault()\n      return\n", "      graph.change()\n\n      if (holdsPress) e.stopPropagation()\n      e.preventDefault()\n      return\n")],
  'dragging-not-declined': [(C, "    this.last_mouse_dragging = true\n", "    this.last_mouse_dragging = !declined\n")],
  'dragging-always-false': [(C, "    this.last_mouse_dragging = true\n", "    this.last_mouse_dragging = false\n")],
  # press side
  'no-reset': [(C, "      if (declined) pointer.reset()\n", "")],
  'isDown-false-not-reset': [(C, "      if (declined) pointer.reset()\n", "      if (declined) pointer.isDown = false\n")],
  'press-always-stop': [(C, "    if (!declined) e.stopPropagation()\n", "    e.stopPropagation()\n")],
  'press-never-stop': [(C, "    if (!declined) e.stopPropagation()\n", "")],
  'no-decline': [(C, "        if (LiteGraph.vueNodesMode) return 'declined'\n", "        if (LiteGraph.vueNodesMode) return\n")],
  'decline-early-return': [(C, "      if (declined) pointer.reset()\n", "      if (declined) { pointer.reset(); return }\n")],
  'decline-all-modes': [(C, "        if (LiteGraph.vueNodesMode) return 'declined'\n", "        return 'declined'\n")],
  # widget
  'widget-always-stop': [(W, "  if (!findDOMWidget()?.onPointerDown) event.stopPropagation()\n", "  event.stopPropagation()\n")],
  'widget-never-stop': [(W, "  if (!findDOMWidget()?.onPointerDown) event.stopPropagation()\n", "  void event\n")],
  'widget-down-always-stop': [(W, '    @pointerdown="stopUnlessDragHandle"\n', '    @pointerdown.stop\n')],
  'widget-move-always-stop': [(W, '    @pointermove="stopUnlessDragHandle"\n', '    @pointermove.stop\n')],
  'widget-up-always-stop': [(W, '    @pointerup="stopUnlessDragHandle"\n', '    @pointerup.stop\n')],
}
for f, a, b in M[name]:
    s = f.read_text()
    assert s.count(a) == 1, (name, a)
    f.write_text(s.replace(a, b))
