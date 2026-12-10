import assert from 'node:assert/strict'
import { test } from 'node:test'

import { TYPE, loadStandIn } from './rgthreeStandIn.mjs'

const { errors, newNode, rgthree } = await loadStandIn({ rgthreeFolderLoaded: ['rgthree.js'] })

const ROW = { on: true, lora: 'a.safetensors', strength: 0.5 }

test('with rgthree.js loaded but other names missing, the console names only what is missing', () => {
  assert.equal(errors.length, 1)
  assert.doesNotMatch(errors[0], /rgthree\.js rgthree\.loadingApiJson/)
  assert.match(errors[0], /utils\.js addConnectionLayoutSupport/)
})

test('with rgthree.js loaded but other names missing, loading API JSON keeps the rows in its prompt', () => {
  rgthree.loadingApiJson = {
    7: { class_type: TYPE, inputs: { clip: ['3', 1], lora_1: ROW, lora_2: { ...ROW, on: false }, '➕ Add Lora': '' } }
  }
  try {
    const node = newNode()
    node.id = 7
    node.onAdded()
    const rows = node.widgets.filter((widget) => widget.name.startsWith('lora_'))
    assert.deepEqual(
      rows.map((widget) => [widget.name, widget.value]),
      [['lora_1', ROW], ['lora_2', { ...ROW, on: false }]]
    )
  } finally {
    rgthree.loadingApiJson = null
  }
})

test('with rgthree.js loaded but other names missing, a node added outside an API JSON load keeps its rows', () => {
  const node = newNode()
  node.configure({ id: 1, widgets_values: [{}, ROW, {}, ''] })
  node.onAdded?.()
  const rows = node.widgets.filter((widget) => widget.name.startsWith('lora_'))
  assert.deepEqual(rows.map((widget) => widget.value), [ROW])
})

test('with rgthree.js loaded but other names missing, the marker says the rows are kept, API JSON included', () => {
  assert.equal(newNode().widgets[0].name, 'rgthree-comfy is missing or changed: rows kept, not editable')
})
