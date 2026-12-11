import { appendFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  addNode,
  createCanvas,
  pointerEvent,
  selectedTitles
} from '@/lib/litegraph/src/__fixtures__/canvasHarness'
import type { LGraphCanvas } from '@/lib/litegraph/src/litegraph'
import { LGraph, LiteGraph } from '@/lib/litegraph/src/litegraph'

vi.mock(import('@/renderer/core/layout/store/layoutStore'))

describe('Vue mode primary press on a node target forwarded to the canvas', () => {
  let graph: LGraph
  let canvas: LGraphCanvas
  beforeEach(() => {
    LiteGraph.vueNodesMode = true
    graph = new LGraph()
    canvas = createCanvas(graph)
    addNode(graph, 'A', 20, 40)
    addNode(graph, 'B', 300, 40)
    canvas.visible_nodes = [...graph.nodes]
  })

  it.for(['panning', 'select'] as const)('%s: what the canvas sets up', (mode) => {
    LiteGraph.leftMouseClickBehavior = mode
    canvas.select(graph.nodes[1])
    canvas.processMouseDown(pointerEvent('pointerdown', 70, 70, { buttons: 1 }))
    const afterDown = {
      dragging_canvas: canvas.dragging_canvas,
      isDown: canvas.pointer.isDown,
      hasOnClick: !!canvas.pointer.onClick,
      hasOnDragStart: !!canvas.pointer.onDragStart
    }
    const offsetBefore = [...canvas.ds.offset]
    canvas.processMouseMove(pointerEvent('pointermove', 170, 150, { buttons: 1 }))
    const offsetAfter = [...canvas.ds.offset]
    const rect = canvas.dragging_rectangle ? [...canvas.dragging_rectangle] : null
    canvas.processMouseUp(pointerEvent('pointerup', 170, 150))
    appendFileSync(process.env.OUTFILE ?? '/dev/null', JSON.stringify({ mode, afterDown, offsetBefore, offsetAfter, rect, selected: selectedTitles(canvas) }) + '\n')
    expect(true).toBe(true)
  })

  it.for(['panning', 'select'] as const)('%s: a click', (mode) => {
    LiteGraph.leftMouseClickBehavior = mode
    canvas.select(graph.nodes[1])
    canvas.processMouseDown(pointerEvent('pointerdown', 70, 70, { buttons: 1 }))
    canvas.processMouseUp(pointerEvent('pointerup', 70, 70))
    appendFileSync(process.env.OUTFILE ?? '/dev/null', JSON.stringify({ mode, clickSelected: selectedTitles(canvas) }) + '\n')
    expect(true).toBe(true)
  })
})
