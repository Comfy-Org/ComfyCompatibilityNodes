import assert from 'node:assert/strict'
import { test } from 'node:test'

import { registered } from './appStub.mjs'
import { keyListeners, pressKey, runFrame } from './browserStubs.mjs'

await import('../../web/comfyui_fill-nodes/tetris_game.js')
const [tetris] = registered

const LEFT = 37
const GRID = 20
const FIRST_PIECE_AT_ROW_0 = [[62, 2], [82, 2], [82, 22], [102, 22]]
let time = 0

function pieceCells(board, node) {
  const cells = []
  const ctx = {
    save() {},
    restore() {},
    translate() {},
    fillText() {},
    fillRect(x, y) {
      if (!['white', 'black'].includes(this.fillStyle)) cells.push([x, y])
    }
  }
  board.draw(ctx, node, 290, 26, 20)
  return cells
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
    setDirtyCanvas() {}
  }
  tetris.nodeCreated(node)
  const board = node.widgets.find((widget) => widget.type === 'fl_tetris')
  board.computedHeight = 424
  node.onAdded()
  t.after(() => node.onRemoved())
  function cells() {
    return pieceCells(board, node)
  }
  function column() {
    return Math.min(...cells().map(([x]) => x))
  }
  cells()
  return {
    node,
    cells,
    column,
    press() {
      board.mouse({ type: 'pointerdown', button: 0, buttons: 1 }, [100, 100], node)
    }
  }
}

function fallIntoView() {
  for (let i = 0; i < 100; i++) runFrame((time += 17))
}

function dropUntilGameOver() {
  for (let i = 0; i < 1000; i++) pressKey(40)
}

function editableElement(tag) {
  return {
    closest(selector) {
      return selector.split(', ').includes(tag) ? this : null
    }
  }
}

test('before any board is pressed an arrow key does nothing and is not prevented', (t) => {
  const board = addTetris(t)
  fallIntoView()
  const before = board.column()
  assert.ok(Number.isFinite(before), 'the piece falls without a press')
  assert.equal(pressKey(LEFT).defaultPrevented, false)
  assert.equal(board.column(), before)
})

const EDITABLE_TARGETS = [
  ['an input', editableElement('input')],
  ['a textarea', editableElement('textarea')],
  ['a select', editableElement('select')],
  [
    'a contenteditable element',
    {
      isContentEditable: true,
      closest() {
        return null
      }
    }
  ]
]

EDITABLE_TARGETS.forEach(([name, target]) =>
  test(`a key typed into ${name} is ignored and not prevented`, (t) => {
    const board = addTetris(t)
    fallIntoView()
    board.press()
    const before = board.column()
    assert.equal(pressKey(LEFT, { target }).defaultPrevented, false)
    assert.equal(board.column(), before)
  })
)

const ARROWS = [
  ['Left', 37, 'moves the piece left', [[42, 2], [62, 2], [62, 22], [82, 22]]],
  ['Right', 39, 'moves the piece right', [[82, 2], [102, 2], [102, 22], [122, 22]]],
  ['Down', 40, 'moves the piece down', [[62, 22], [82, 22], [82, 42], [102, 42]]],
  ['Up', 38, 'rotates the piece', [[102, 2], [82, 22], [102, 22], [82, 42]]]
]

ARROWS.forEach(([name, which, effect, after]) =>
  test(`after a press on the board the ${name} arrow ${effect} and is prevented`, (t) => {
    t.mock.method(Math, 'random', () => 0)
    const board = addTetris(t)
    fallIntoView()
    board.press()
    assert.deepEqual(board.cells(), FIRST_PIECE_AT_ROW_0)
    assert.equal(pressKey(which).defaultPrevented, true)
    assert.deepEqual(board.cells(), after)
  })
)

test('a piece still above the board is not drawn', (t) => {
  t.mock.method(Math, 'random', () => 0)
  const board = addTetris(t)
  assert.deepEqual(board.cells(), [])
})

test('after Game Over an arrow key is left alone', (t) => {
  t.mock.method(Math, 'random', () => 0)
  const board = addTetris(t)
  board.press()
  dropUntilGameOver()
  const before = board.cells()
  assert.equal(pressKey(LEFT).defaultPrevented, false)
  assert.deepEqual(board.cells(), before)
})

test('after a press on the board a key that is not an arrow is left alone', (t) => {
  const board = addTetris(t)
  fallIntoView()
  board.press()
  const before = board.cells()
  assert.equal(pressKey(32).defaultPrevented, false)
  assert.deepEqual(board.cells(), before)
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
  const before = board.column()
  assert.equal(pressKey(LEFT).defaultPrevented, true)
  board.node.graph.list_of_graphcanvas = []
  assert.equal(pressKey(LEFT).defaultPrevented, false)
  assert.equal(board.column(), before - GRID)
})

test('a key another handler already prevented is left alone', (t) => {
  const board = addTetris(t)
  fallIntoView()
  board.press()
  const before = board.column()
  pressKey(LEFT, { defaultPrevented: true })
  assert.equal(board.column(), before)
})
