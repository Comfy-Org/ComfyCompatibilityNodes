import assert from 'node:assert/strict'
import { test } from 'node:test'

import { FakeElement, installFakeDocument, stubComfyModules } from './denoFakeDom.mjs'

stubComfyModules()

installFakeDocument()
globalThis.Image = class extends FakeElement {
  constructor() {
    super('img')
  }
}
globalThis.ResizeObserver = class {
  observe() {}
  disconnect() {}
}
globalThis.__denoTestApp = {
  canvas: { selected_nodes: {}, setDirty() {} },
  graph: { setDirtyCanvas() {} }
}
globalThis.__denoTestApi = {
  apiURL: (path) => path,
  fetchApi: async () => ({ ok: false, json: async () => ({}) })
}

const { patchMultiImageLoader } = await import(
  '../../web/comfyui-deno-custom-nodes/loader_core.js'
)

class Widget {
  #value
  constructor(name, value) {
    this.name = name
    this.#value = value
    this.options = {}
  }
  get value() {
    return this.#value
  }
  set value(next) {
    this.#value = next
  }
}

function makeLoader() {
  const calls = []
  const nodeType = function () {}
  patchMultiImageLoader(nodeType, { inputFolderBrowser: true, notifySequencers: false })
  Object.assign(globalThis.__denoTestApp.canvas, {
    emitBeforeChange: () => calls.push(['before', state()]),
    emitAfterChange: () => calls.push(['after', state()])
  })
  const state = () => node.widgets.map((widget) => widget.value).join('|')
  const node = Object.create(nodeType.prototype)
  Object.assign(node, {
    id: 1,
    size: [360, 520],
    properties: {},
    flags: {},
    outputs: [],
    inputs: [],
    widgets: [new Widget('image_paths', ''), new Widget('disabled_image_paths', '')],
    graph: {
      setDirtyCanvas() {}
    },
    addDOMWidget(name, type, element) {
      this.panel = element
      return { name, type, element, options: {} }
    },
    setSize(size) {
      this.size = size
    },
    setDirtyCanvas() {},
    computeSize: () => [360, 520]
  })
  node.onNodeCreated()
  const steps = () => calls.map(([event]) => event)
  const changed = () => calls.length === 2 && calls[0][1] !== calls[1][1]
  return { node, steps, changed }
}

function cards(element, found = []) {
  if (element.dataset?.path) found.push(element)
  for (const child of element.children ?? []) cards(child, found)
  return found
}

test('a card toggle records one undo step', () => {
  const { node, steps, changed } = makeLoader()
  node.widgets[0].value = 'a.png\nb.png'
  const [first] = cards(node.panel)
  assert.ok(first, 'the loader renders a card for each path')
  first.onclick(new Event('click', { cancelable: true }))
  assert.equal(node.widgets[1].value, 'a.png')
  assert.deepEqual(steps(), ['before', 'after'])
  assert.ok(changed(), 'the edit lands between the two events')
})

test('a configure records no undo step', () => {
  const { node, steps } = makeLoader()
  node.widgets[0].value = 'a.png\nb.png'
  node.widgets[1].value = 'b.png'
  node.onConfigure?.({})
  assert.ok(cards(node.panel).length >= 2, 'the configure renders the cards')
  assert.deepEqual(steps(), [])
})

test('an edit that throws still closes its undo step', async () => {
  const { asUndoStep } = await import('../../web/comfyui-deno-custom-nodes/undo_step.js')
  const calls = []
  const canvas = { emitBeforeChange: () => calls.push('before'), emitAfterChange: () => calls.push('after') }
  const edit = asUndoStep(() => canvas, () => {
    throw new Error('edit failed')
  })
  assert.throws(edit, /edit failed/)
  assert.deepEqual(calls, ['before', 'after'])
})

test('an edit returns its result, and runs without a canvas', async () => {
  const { asUndoStep } = await import('../../web/comfyui-deno-custom-nodes/undo_step.js')
  assert.equal(asUndoStep(() => undefined, () => 'done')(), 'done')
})

test('a canvas without the change events fails before the edit', async () => {
  const { asUndoStep } = await import('../../web/comfyui-deno-custom-nodes/undo_step.js')
  let edited = false
  const edit = asUndoStep(() => ({}), () => {
    edited = true
  })
  assert.throws(edit, TypeError)
  assert.equal(edited, false)
})
