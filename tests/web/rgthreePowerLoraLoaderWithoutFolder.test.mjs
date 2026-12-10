import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ROWS, TYPE, contents, loadStandIn, rowWidgets, rowsMenu, savedRows } from './rgthreeStandIn.mjs'

const { calls, rgthree, loadedNode } = await loadStandIn({ rgthreeFolderLoaded: false })

test("without rgthree's folder loaded, the stand-in keeps its rows, menu and ? help, and leaves out the rest", () => {
  const node = loadedNode()
  assert.deepEqual(savedRows(node), ROWS)
  assert.deepEqual(contents(rowsMenu(node)).slice(0, 2), ['LoRA rows', null])
  assert.equal(rowsMenu(node).length, 2)
  node.getSlotMenuOptions({ widget: rowWidgets(node)[0] })[0].callback()
  rgthree.loadingApiJson = { 1: { class_type: TYPE, inputs: { lora_1: ROWS[0] } } }
  try {
    node.onAdded()
  } finally {
    rgthree.loadingApiJson = null
  }
  assert.deepEqual(savedRows(node), ROWS)
  node.onKeyDown({ key: '?' })
  assert.deepEqual(calls, [['help', TYPE]])
})
