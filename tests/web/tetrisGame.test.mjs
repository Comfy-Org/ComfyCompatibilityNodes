import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

import { keyListeners, pressKey, runFrame } from './browserStubs.mjs'

const APP_STUB = 'stub:app'
const registered = []
globalThis.registerExtension = (extension) => registered.push(extension)
registerHooks({
  resolve: (specifier, context, nextResolve) =>
    specifier.endsWith('/scripts/app.js')
      ? { url: APP_STUB, shortCircuit: true }
      : nextResolve(specifier, context),
  load: (url, context, nextLoad) =>
    url === APP_STUB
      ? {
          format: 'module',
          source: 'export const app = { registerExtension: globalThis.registerExtension }',
          shortCircuit: true
        }
      : nextLoad(url, context)
})
await import('../../web/comfyui_fill-nodes/tetris_game.js')
const [tetris] = registered

const LEFT = 37
const GRID = 20
let time = 0

function piecesLeftEdge(board, node) {
  const xs = []
  const ctx = {
    save() {},
    restore() {},
    translate() {},
    fillText() {},
    fillRect(x) {
      if (!['white', 'black'].includes(this.fillStyle)) xs.push(x)
    }
  }
  board.draw(ctx, node, 290, 26, 20)
  return Math.min(...xs)
}

function addTetris(t) {
  const node = {
    comfyClass: 'FL_TetrisGame (Compat)',
    widgets: [],
    graph: { list_of_graphcanvas: [{}] },
    addWidget(type, name, value, callback) {
      const widget = { type, name, value, callback }
      this.widgets.push(widget)
      return widget
    },
    addCustomWidget(widget) {
      this.widgets.push(widget)
      return widget
    },
    setSize() {},
    setDirtyCanvas() {}
  }
  tetris.nodeCreated(node)
  const board = node.widgets.find((widget) => widget.type === 'fl_tetris')
  board.computedHeight = 424
  node.onAdded()
  t.after(() => node.onRemoved())
  const column = () => piecesLeftEdge(board, node)
  column()
  return {
    node,
    column,
    press: () =>
      board.mouse({ type: 'pointerdown', button: 0, buttons: 1 }, [100, 100], node)
  }
}

function fallIntoView() {
  for (let i = 0; i < 100; i++) runFrame((time += 17))
}

test('an arrow key with no running game does nothing and is not prevented', (t) => {
  const board = addTetris(t)
  fallIntoView()
  const before = board.column()
  assert.ok(Number.isFinite(before), 'the piece falls without a press')
  assert.equal(pressKey(LEFT).defaultPrevented, false)
  assert.equal(board.column(), before)
})

test('a key typed into an editable element is ignored and not prevented', (t) => {
  const board = addTetris(t)
  fallIntoView()
  board.press()
  const before = board.column()
  const textarea = {
    closest(selector) {
      return selector.split(', ').includes('textarea') ? this : null
    }
  }
  assert.equal(pressKey(LEFT, { target: textarea }).defaultPrevented, false)
  assert.equal(board.column(), before)
})

test('after a press on the board an arrow key moves the piece and is prevented', (t) => {
  const board = addTetris(t)
  fallIntoView()
  board.press()
  const before = board.column()
  assert.equal(pressKey(LEFT).defaultPrevented, true)
  assert.equal(board.column(), before - GRID)
  assert.equal(pressKey(32).defaultPrevented, false, 'a key that is not an arrow is left alone')
})

test('with two boards only the last one pressed moves', (t) => {
  const first = addTetris(t)
  const second = addTetris(t)
  fallIntoView()
  const [firstBefore, secondBefore] = [first.column(), second.column()]
  first.press()
  second.press()
  pressKey(LEFT)
  assert.equal(first.column(), firstBefore)
  assert.equal(second.column(), secondBefore - GRID)
})

test('removing the active board removes its listener and leaves no game active', (t) => {
  const removed = addTetris(t)
  const other = addTetris(t)
  fallIntoView()
  removed.press()
  const before = removed.column()
  pressKey(LEFT)
  assert.equal(removed.column(), before - GRID)

  const listeners = keyListeners.size
  removed.node.onRemoved()
  assert.equal(keyListeners.size, listeners - 1)
  const otherBefore = other.column()
  assert.equal(pressKey(LEFT).defaultPrevented, false)
  assert.equal(other.column(), otherBefore)

  removed.node.onAdded()
  const readded = removed.column()
  assert.equal(pressKey(LEFT).defaultPrevented, false, 'a board added back waits for a press')
  assert.equal(removed.column(), readded)
})

test('a pressed board whose graph is no longer on the canvas leaves the key alone', (t) => {
  const board = addTetris(t)
  fallIntoView()
  board.press()
  board.node.graph.list_of_graphcanvas = []
  const before = board.column()
  assert.equal(pressKey(LEFT).defaultPrevented, false)
  assert.equal(board.column(), before)
})

test('a key another handler already prevented is left alone', (t) => {
  const board = addTetris(t)
  fallIntoView()
  board.press()
  const before = board.column()
  pressKey(LEFT, { defaultPrevented: true })
  assert.equal(board.column(), before)
})
