import assert from 'node:assert/strict'
import { test } from 'node:test'

import { addCanvasGame } from '../../web/comfyui_fill-nodes/canvas_game.js'

const frames = new Map()
let lastFrameId = 0
const keyListeners = new Set()

globalThis.requestAnimationFrame = (callback) => {
  frames.set(++lastFrameId, callback)
  return lastFrameId
}
globalThis.cancelAnimationFrame = (id) => frames.delete(id)
globalThis.document = {
  addEventListener: (type, listener) => keyListeners.add(listener),
  removeEventListener: (type, listener) => keyListeners.delete(listener)
}

function runFrame(time) {
  const due = [...frames.values()]
  frames.clear()
  for (const callback of due) callback(time)
}

const ctx = { save() {}, restore() {}, translate() {} }

function addGame() {
  const calls = []
  const node = {
    graph: null,
    widgets: [],
    onRemoved: () => calls.push('original onRemoved'),
    addCustomWidget(widget) {
      this.widgets.push(widget)
      return widget
    },
    setDirtyCanvas() {}
  }
  addCanvasGame(node, {
    name: 'game',
    type: 'test_game',
    padding: 10,
    minSize: [100, 50],
    resize: (width, height) => calls.push(['resize', width, height]),
    step: () => calls.push('step'),
    draw: () => calls.push('draw'),
    press: (x, y) => calls.push(['press', x, y]),
    drag: (x, y) => calls.push(['drag', x, y]),
    release: () => calls.push('release'),
    keydown: (event) => calls.push(['keydown', event.key])
  })
  const [widget] = node.widgets
  const drawAt = (y, width = 300, rowHeight = 200) => {
    widget.computedHeight = rowHeight
    widget.draw(ctx, node, width, y, 20)
  }
  const pointer = (type, pos, { button = 0, buttons = 1 } = {}) =>
    widget.mouse({ type, button, buttons }, pos, node)
  return { node, widget, calls, drawAt, pointer }
}

test('is a canvas widget that is not saved and grows from its minimum size', () => {
  const { widget } = addGame()
  assert.equal(widget.serialize, false)
  assert.deepEqual(widget.computeLayoutSize(), { minWidth: 120, minHeight: 70 })
})

test('resizes the game when the drawn field changes size', () => {
  const { calls, drawAt } = addGame()
  drawAt(40)
  drawAt(40)
  drawAt(40, 400)
  assert.deepEqual(calls.filter(Array.isArray), [
    ['resize', 280, 180],
    ['resize', 380, 180]
  ])
})

test('a primary press in the field starts a hold that follows the pointer until it is released', () => {
  const { calls, drawAt, pointer } = addGame()
  drawAt(40)
  assert.equal(pointer('pointerdown', [60, 80]), true)
  assert.equal(pointer('pointermove', [400, 300]), true)
  assert.equal(pointer('pointerup', [400, 300], { buttons: 0 }), true)
  assert.equal(pointer('pointermove', [70, 90]), false)
  assert.deepEqual(calls.slice(2), [['press', 50, 30], ['drag', 390, 250], 'release'])
})

test('a cancel or a move with no button held ends the hold', () => {
  for (const [type, buttons] of [['pointercancel', 1], ['pointermove', 0]]) {
    const { calls, drawAt, pointer } = addGame()
    drawAt(40)
    pointer('pointerdown', [60, 80])
    pointer(type, [70, 90], { buttons })
    pointer('pointermove', [80, 100])
    assert.deepEqual(calls.slice(2), [['press', 50, 30], 'release'], type)
  }
})

test('measures the pointer from where the field was last drawn', () => {
  const { calls, drawAt, pointer } = addGame()
  drawAt(40)
  drawAt(100)
  pointer('pointerdown', [60, 140])
  assert.deepEqual(calls.at(-1), ['press', 50, 30])
})

test('leaves other presses to the canvas', () => {
  const { calls, drawAt, pointer } = addGame()
  assert.equal(pointer('pointerdown', [60, 80]), false)
  drawAt(40)
  assert.equal(pointer('pointerdown', [60, 80], { button: 2 }), false)
  assert.equal(pointer('pointerdown', [5, 80]), false)
  assert.equal(pointer('pointerdown', [60, 45]), false)
  assert.equal(pointer('pointermove', [60, 80]), false)
  assert.deepEqual(calls.slice(2), [])
})

test('steps at 60 Hz and takes keys only while the node is in a graph', () => {
  const { node, calls, drawAt, pointer } = addGame()
  assert.equal(frames.size, 0)
  assert.equal(keyListeners.size, 0)

  node.onAdded()
  drawAt(40)
  const steps = () => calls.filter((call) => call === 'step').length
  runFrame(1000)
  runFrame(1060)
  assert.equal(steps(), 3)
  runFrame(5000)
  assert.ok(steps() > 3 && steps() <= 3 + 4, 'a stalled loop catches up at most 4 steps')
  for (const listener of keyListeners) listener({ key: 'ArrowLeft' })
  assert.deepEqual(calls.at(-1), ['keydown', 'ArrowLeft'])

  pointer('pointerdown', [60, 80])
  node.onRemoved()
  assert.equal(frames.size, 0)
  assert.equal(keyListeners.size, 0)
  assert.deepEqual(calls.slice(-2), ['release', 'original onRemoved'])
})

test('neither steps nor takes keys before the field is drawn', () => {
  const { node, calls } = addGame()
  node.onAdded()
  runFrame(0)
  runFrame(100)
  for (const listener of keyListeners) listener({ key: 'ArrowLeft' })
  assert.deepEqual(calls, [])
  node.onRemoved()
})
