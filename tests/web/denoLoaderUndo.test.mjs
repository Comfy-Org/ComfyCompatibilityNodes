import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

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

class FakeElement extends EventTarget {
  constructor(tagName) {
    super()
    this.tagName = String(tagName).toUpperCase()
    this.children = []
    this.style = {}
    this.dataset = {}
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false }
    this.textContent = ''
    this.parentNode = null
  }
  get isConnected() {
    return false
  }
  get firstChild() {
    return this.children[0] ?? null
  }
  append(...nodes) {
    for (const node of nodes) this.appendChild(node)
  }
  appendChild(node) {
    if (node && typeof node === 'object') {
      node.parentNode = this
      this.children.push(node)
    }
    return node
  }
  replaceChildren(...nodes) {
    this.children = []
    this.append(...nodes)
  }
  insertBefore(node) {
    return this.appendChild(node)
  }
  remove() {
    if (this.parentNode)
      this.parentNode.children = this.parentNode.children.filter((child) => child !== this)
  }
  removeChild(node) {
    node.remove()
    return node
  }
  setAttribute(name, value) {
    this[`attr:${name}`] = String(value)
  }
  getAttribute(name) {
    return this[`attr:${name}`] ?? null
  }
  removeAttribute(name) {
    delete this[`attr:${name}`]
  }
  matches(selector) {
    const data = /^\[data-([a-z-]+)\]$/.exec(selector)
    if (!data) return this.tagName === selector.toUpperCase()
    const key = data[1].replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())
    return key in this.dataset
  }
  querySelectorAll(selector) {
    return this.children.flatMap((child) => [
      ...(child.matches(selector) ? [child] : []),
      ...child.querySelectorAll(selector)
    ])
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null
  }
  closest() {
    return null
  }
  contains() {
    return false
  }
  focus() {}
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }
  }
  setPointerCapture() {}
  releasePointerCapture() {}
  hasPointerCapture() {
    return false
  }
}

globalThis.document = {
  createElement: (tag) => new FakeElement(tag),
  body: new FakeElement('body'),
  head: new FakeElement('head'),
  getElementById: () => null,
  addEventListener() {},
  removeEventListener() {}
}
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
