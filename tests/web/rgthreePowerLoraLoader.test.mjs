import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'

import { ROWS, TYPE, contents, loadStandIn, rowWidgets, rowsMenu, savedRows } from './rgthreeStandIn.mjs'

const { events, calls, rgthree, register, newNode, loadedNode } = await loadStandIn({ rgthreeFolderLoaded: true })

beforeEach(() => {
  events.length = 0
  calls.length = 0
})

test('a new node, created without widgets, gets its header and Add Lora button', () => {
  assert.deepEqual(
    newNode().widgets.map((widget) => widget.name),
    ['divider', 'PowerLoraLoaderHeaderWidget', 'divider', '➕ Add Lora']
  )
})

test('a saved node loads back with every row, and saves the same values again', () => {
  const node = loadedNode()
  assert.deepEqual(
    rowWidgets(node).map((widget) => widget.name),
    ['lora_1', 'lora_2', 'lora_3']
  )
  assert.deepEqual(savedRows(node), ROWS)
  assert.deepEqual(savedRows(loadedNode(savedRows(node))), ROWS)
})

test('the node menu lists each row, with the same items as its right-click menu', () => {
  const node = loadedNode()
  const [entry, separator] = rowsMenu(node)
  assert.equal(entry.content, 'LoRA rows')
  assert.equal(separator, null)
  assert.deepEqual(contents(entry.submenu.options), [
    '1. a.safetensors (on)',
    '2. b.safetensors (off)',
    '3. c.safetensors (on)'
  ])
  assert.deepEqual(
    contents(node.getSlotMenuOptions({ widget: rowWidgets(node)[1] })),
    contents(entry.submenu.options[1].submenu.options)
  )
})

test('a right-click row change is one canvas change', () => {
  const node = loadedNode()
  const items = node.getSlotMenuOptions({ widget: rowWidgets(node)[1] })
  items.find((item) => item?.content.includes('Move Up')).callback()
  assert.deepEqual(events, ['before', 'dirty', 'after'])
  assert.deepEqual(
    rowWidgets(node).map((widget) => widget.value.lora),
    ['b.safetensors', 'a.safetensors', 'c.safetensors']
  )
})

test('a node menu row change is one canvas change', () => {
  const node = loadedNode()
  const [entry] = rowsMenu(node)
  entry.submenu.options[2].submenu.options.find((item) => item?.content.includes('Remove')).callback()
  assert.deepEqual(events, ['before', 'dirty', 'after'])
  assert.deepEqual(savedRows(node), ROWS.slice(0, 2))
})

test('a node without rows has no LoRA rows entry, but keeps rgthree help', () => {
  assert.deepEqual(contents(rowsMenu(newNode())), ['🛟 Node Help'])
})

test("Show Info opens rgthree's lora info dialog for that row", () => {
  const node = loadedNode()
  node.getSlotMenuOptions({ widget: rowWidgets(node)[2] })[0].callback()
  assert.deepEqual(calls, [['info', 'c.safetensors']])
})

test("rgthree's connections layout menu is added to the stand-in", async () => {
  const nodeType = await register()
  assert.deepEqual(calls, [['layout', nodeType]])
})

test('loading API JSON gives the stand-in the rows in its prompt', () => {
  rgthree.loadingApiJson = {
    7: { class_type: TYPE, inputs: { clip: ['3', 1], lora_1: ROWS[0], lora_2: ROWS[1], '➕ Add Lora': '' } }
  }
  try {
    const node = newNode()
    node.id = 7
    node.onAdded()
    assert.deepEqual(savedRows(node), ROWS.slice(0, 2))
  } finally {
    rgthree.loadingApiJson = null
  }
})

test('a node added outside an API JSON load keeps its rows', () => {
  const node = loadedNode()
  node.onAdded()
  assert.deepEqual(savedRows(node), ROWS)
})
