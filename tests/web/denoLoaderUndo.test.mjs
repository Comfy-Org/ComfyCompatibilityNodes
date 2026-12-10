import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

import { FakeElement, installFakeDocument } from './denoFakeDom.mjs'

const stubs = {
  '/scripts/app.js': 'export const app = globalThis.__denoTestApp',
  '/scripts/api.js': 'export const api = globalThis.__denoTestApi'
}
registerHooks({
  resolve(specifier, context, nextResolve) {
    const stub = Object.keys(stubs).find((suffix) => specifier.endsWith(suffix))
    if (stub)
      return {
        url: `data:text/javascript,${encodeURIComponent(stubs[stub])}`,
        shortCircuit: true
      }
    return nextResolve(specifier, context)
  }
})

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
      beforeChange: () => calls.push('before'),
      afterChange: () => calls.push('after'),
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
  return { node, calls }
}

function cards(element, found = []) {
  if (element.dataset?.path) found.push(element)
  for (const child of element.children ?? []) cards(child, found)
  return found
}

test('a card toggle records one undo step', () => {
  const { node, calls } = makeLoader()
  node.widgets[0].value = 'a.png\nb.png'
  calls.length = 0
  const [first] = cards(node.panel)
  assert.ok(first, 'the loader renders a card for each path')
  first.onclick(new Event('click', { cancelable: true }))
  assert.equal(node.widgets[1].value, 'a.png')
  assert.deepEqual(calls, ['before', 'after'])
})

test('a configure records no undo step', () => {
  const { node, calls } = makeLoader()
  node.widgets[0].value = 'a.png\nb.png'
  node.widgets[1].value = 'b.png'
  node.onConfigure?.({})
  assert.ok(cards(node.panel).length >= 2, 'the configure renders the cards')
  assert.deepEqual(calls, [])
})
