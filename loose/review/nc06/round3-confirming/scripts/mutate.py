import sys, pathlib
root = pathlib.Path(sys.argv[1])
name = sys.argv[2]
C = root / 'src/lib/litegraph/src/LGraphCanvas.ts'
W = root / 'src/renderer/extensions/vueNodes/widgets/components/WidgetDOM.vue'
M = {
  'no-up-guard': (C, "    if (LiteGraph.vueNodesMode && !pointer.isDown) return\n", ""),
  'up-guard-all-modes': (C, "    if (LiteGraph.vueNodesMode && !pointer.isDown) return\n", "    if (!pointer.isDown) return\n"),
  'no-reset': (C, "      if (declined) pointer.reset()\n", ""),
  'isDown-false-not-reset': (C, "      if (declined) pointer.reset()\n", "      if (declined) pointer.isDown = false\n"),
  'always-stop': (C, "    if (!declined) e.stopPropagation()\n", "    e.stopPropagation()\n"),
  'never-stop': (C, "    if (!declined) e.stopPropagation()\n", ""),
  'no-decline': (C, "        if (LiteGraph.vueNodesMode) return 'declined'\n", "        if (LiteGraph.vueNodesMode) return\n"),
  'decline-early-return': (C, "      if (declined) pointer.reset()\n", "      if (declined) { pointer.reset(); return }\n"),
  'up-guard-getNodeOnPos': (C, "    if (LiteGraph.vueNodesMode && !pointer.isDown) return\n\n    this.adjustMouseEvent(e)\n", "\n    this.adjustMouseEvent(e)\n    if (LiteGraph.vueNodesMode && !pointer.isDown && graph.getNodeOnPos(e.canvasX, e.canvasY, this.visible_nodes)) return\n"),
  'widget-always-stop': (W, "  if (!findDOMWidget()?.onPointerDown) event.stopPropagation()\n", "  event.stopPropagation()\n"),
  'widget-never-stop': (W, "  if (!findDOMWidget()?.onPointerDown) event.stopPropagation()\n", "  void event\n"),
  'dragging-always-true': (C, "    this.last_mouse_dragging = !declined\n", "    this.last_mouse_dragging = true\n"),
  'dragging-always-false': (C, "    this.last_mouse_dragging = !declined\n", "    this.last_mouse_dragging = false\n"),
  'decline-all-modes': (C, "        if (LiteGraph.vueNodesMode) return 'declined'\n", "        return 'declined'\n"),
  'widget-move-always-stop': (W, '    @pointermove="stopUnlessDragHandle"\n', '    @pointermove.stop\n'),
  'widget-up-always-stop': (W, '    @pointerup="stopUnlessDragHandle"\n', '    @pointerup.stop\n'),
  'widget-down-always-stop': (W, '    @pointerdown="stopUnlessDragHandle"\n', '    @pointerdown.stop\n'),
}
f, a, b = M[name]
s = f.read_text()
assert s.count(a) == 1, name
f.write_text(s.replace(a, b))
