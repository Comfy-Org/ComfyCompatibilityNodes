import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { documentListenerCount, frames, keyListeners, pressKey, runFrame } from './browserStubs.mjs'
import { addCanvasGame } from '../../web/comfyui_fill-nodes/canvas_game.js'

const secondCopy = await import('../../web/comfyui_fill-nodes/canvas_game.js?second-copy')

const ctx = { save() {}, restore() {}, translate() {} }

function addGame({ add = addCanvasGame, takesKeys = true, onAdded } = {}) {
  const calls = []
  const node = {
    graph: { list_of_graphcanvas: [{}] },
    widgets: [],
    onRemoved() {
      calls.push('original onRemoved')
    },
    addCustomWidget(widget) {
      this.widgets.push(widget)
      return widget
    },
    setDirtyCanvas() {
      calls.push('dirty')
    }
  }
  if (onAdded) node.onAdded = onAdded
  function keydown(event) {
    calls.push(['key', event.which])
    return true
  }
  add(node, {
    name: 'game',
    type: 'test_game',
    padding: 10,
    minSize: [100, 50],
    resize(width, height) {
      calls.push(['resize', width, height])
    },
    step() {
      calls.push('step')
    },
    draw() {
      calls.push('draw')
    },
    press(x, y) {
      calls.push(['press', x, y])
    },
    drag(x, y) {
      calls.push(['drag', x, y])
    },
    keydown: takesKeys ? keydown : undefined
  })
  const [widget] = node.widgets
  function drawAt(y, width = 300, rowHeight = 200) {
    widget.computedHeight = rowHeight
    widget.draw(ctx, node, width, y, 20)
  }
  function pointer(type, pos, { button = 0, buttons = 1 } = {}) {
    return widget.mouse({ type, button, buttons }, pos, node)
  }
  return { node, widget, calls, drawAt, pointer }
}

function addRunningGame(t, options) {
  const game = addGame(options)
  game.node.onAdded()
  t.after(() => game.node.onRemoved())
  game.drawAt(40)
  return game
}

function countOf(calls, name) {
  return calls.filter((call) => call === name).length
}

function keysTaken({ calls }) {
  return calls.filter((call) => call[0] === 'key')
}

test('is not saved and asks for at least the game minimum size plus padding', () => {
  const { widget } = addGame()
  assert.equal(widget.serialize, false)
  assert.deepEqual(widget.computeLayoutSize(), { minWidth: 120, minHeight: 70 })
})

test('resizes the game when the drawn field changes width or height', () => {
  const { calls, drawAt } = addGame()
  drawAt(40)
  drawAt(40)
  drawAt(40, 400)
  drawAt(40, 400, 300)
  assert.deepEqual(calls.filter(Array.isArray), [
    ['resize', 280, 180],
    ['resize', 380, 180],
    ['resize', 380, 280]
  ])
})

test('a primary press in the field starts a hold that follows the pointer until it is released', () => {
  const { calls, drawAt, pointer } = addGame()
  drawAt(40)
  assert.equal(pointer('pointerdown', [60, 80]), true)
  assert.equal(pointer('pointermove', [400, 300]), true)
  assert.equal(pointer('pointerup', [400, 300], { buttons: 0 }), true)
  assert.equal(pointer('pointermove', [70, 90]), false)
  assert.deepEqual(calls.slice(2), [['press', 50, 30], ['drag', 390, 250]])
})

const HOLD_ENDINGS = [
  ['a pointercancel', 'pointercancel', [70, 90], { buttons: 1 }],
  ['a move with no button held', 'pointermove', [70, 90], { buttons: 0 }],
  ['a non-primary press', 'pointerdown', [70, 90], { button: 2 }],
  ['a press outside the field', 'pointerdown', [5, 80], {}]
]

HOLD_ENDINGS.forEach(([name, type, pos, options]) =>
  test(`${name} ends the hold`, () => {
    const { calls, drawAt, pointer } = addGame()
    drawAt(40)
    pointer('pointerdown', [60, 80])
    pointer(type, pos, options)
    pointer('pointermove', [80, 100])
    assert.deepEqual(calls.slice(2), [['press', 50, 30]])
  })
)

test('measures the pointer from where the field was last drawn', () => {
  const { calls, drawAt, pointer } = addGame()
  drawAt(40)
  drawAt(100)
  pointer('pointerdown', [60, 140])
  assert.deepEqual(calls.at(-1), ['press', 50, 30])
})

test('returns false and calls nothing for a press before the first draw, a non-primary press, a press outside the field or a move without a hold', () => {
  const { calls, drawAt, pointer } = addGame()
  assert.equal(pointer('pointerdown', [60, 80]), false)
  drawAt(40)
  assert.equal(pointer('pointerdown', [60, 80], { button: 2 }), false)
  assert.equal(pointer('pointerdown', [5, 80]), false)
  assert.equal(pointer('pointerdown', [60, 45]), false)
  assert.equal(pointer('pointermove', [60, 80]), false)
  assert.deepEqual(calls.slice(2), [])
})

test('steps 60 times a second and catches up at most 4 steps after a stalled frame', (t) => {
  const { calls } = addRunningGame(t)
  runFrame(1000)
  runFrame(1060)
  assert.equal(countOf(calls, 'step'), 3)
  runFrame(5000)
  assert.equal(countOf(calls, 'step'), 3 + 4)
})

test('runs its loop and its document listeners from onAdded to onRemoved, and removal ends a hold', () => {
  const { node, calls, drawAt, pointer } = addGame()
  assert.equal(frames.size, 0)
  assert.equal(documentListenerCount(), 0)

  node.onAdded()
  assert.equal(frames.size, 1)
  assert.equal(keyListeners.size, 1)
  assert.equal(documentListenerCount(), 2)
  drawAt(40)
  pointer('pointerdown', [60, 80])

  node.onRemoved()
  assert.equal(frames.size, 0)
  assert.equal(documentListenerCount(), 0)
  assert.equal(pointer('pointermove', [70, 90]), false)
  assert.equal(calls.at(-1), 'original onRemoved')
})

test('the node\'s own onAdded runs with its arguments', () => {
  const added = []
  function onAdded(graph) {
    added.push(graph)
  }
  const { node } = addGame({ onAdded })
  node.onAdded('graph')
  node.onRemoved()
  assert.deepEqual(added, ['graph'])
})

test('a game without keydown adds no keydown listener', (t) => {
  addRunningGame(t, { takesKeys: false })
  assert.equal(frames.size, 1)
  assert.equal(keyListeners.size, 0)
})

test('does not step or redraw before the field is drawn', () => {
  const { node, calls } = addGame()
  node.onAdded()
  runFrame(0)
  runFrame(100)
  assert.deepEqual(calls, [])
  node.onRemoved()
})

test('a frame redraws the canvas only if the field was drawn since the last frame', (t) => {
  const { calls, drawAt } = addRunningGame(t)
  runFrame(1000)
  runFrame(1017)
  drawAt(40)
  runFrame(1034)
  assert.equal(countOf(calls, 'dirty'), 2)
})

test('with two copies of the module only the game pressed last takes keys', (t) => {
  const first = addRunningGame(t)
  const second = addRunningGame(t, { add: secondCopy.addCanvasGame })
  first.pointer('pointerdown', [60, 80])
  second.pointer('pointerdown', [60, 80])
  pressKey(37)
  assert.deepEqual(keysTaken(first), [])
  assert.deepEqual(keysTaken(second), [['key', 37]])
})

function readRepoFile(path) {
  return readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')
}

function fileAddedByPatch(patch, path) {
  const [, hunk] = patch.split(`+++ b/${path}\n`)
  const [added] = hunk.split('\ndiff --git ')
  const lines = added.split('\n').filter((line) => line.startsWith('+'))
  return lines.map((line) => line.slice(1)).join('\n') + '\n'
}

test('is the canvas_game.js that upstream.patch adds to the pack', () => {
  const patch = readRepoFile('compat/comfyui_fill-nodes/upstream.patch')
  assert.equal(
    readRepoFile('web/comfyui_fill-nodes/canvas_game.js'),
    fileAddedByPatch(patch, 'web/nodes/games/canvas_game.js')
  )
})
