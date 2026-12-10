import assert from 'node:assert/strict'
import { test } from 'node:test'

import { FakeElement, installFakeDocument, stubComfyModules } from './denoFakeDom.mjs'

stubComfyModules()
installFakeDocument()
globalThis.window = {
  location: { href: 'http://localhost/', origin: 'http://localhost' },
  addEventListener() {},
  removeEventListener() {}
}
globalThis.CSS = { escape: (value) => value }
globalThis.Image = class extends FakeElement {
  constructor() {
    super('img')
  }
}
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.__denoTestApp = {
  canvas: { selected_nodes: {}, setDirty() {} },
  graph: { setDirtyCanvas() {} }
}
globalThis.__denoTestApi = {
  apiURL: (path) => path,
  fetchApi: () => new Promise(() => {})
}

const { patchMultiImageLoader } = await import(
  '../../web/comfyui-deno-custom-nodes/loader_core.js'
)
const { setupH3AudioPanel } = await import(
  '../../web/comfyui-deno-custom-nodes/h3_audio_panel.js'
)

function domWidget(name, initial) {
  let stored = initial
  const widget = { name, options: {}, callback: undefined }
  Object.defineProperty(widget, 'value', {
    get() {
      return stored
    },
    set(next) {
      stored = next
      this.callback?.(this.value)
    }
  })
  return widget
}

const TWO_AUDIO_ROWS = JSON.stringify([
  { id: 'first', path: 'a.wav', enabled: true },
  { id: 'second', path: 'b.wav', enabled: true }
])

function makeLoader({ h3 = false } = {}) {
  const calls = []
  const nodeType = function () {}
  patchMultiImageLoader(nodeType, {
    inputFolderBrowser: true,
    notifySequencers: false,
    ...(h3 && { setupReferenceAudio: setupH3AudioPanel, outputSizeHint: false, maxImages: 9 })
  })
  const node = Object.create(nodeType.prototype)
  const widgets = [domWidget('image_paths', ''), domWidget('disabled_image_paths', '')]
  if (h3) widgets.push(domWidget('audio_sources', '[]'))
  Object.assign(node, {
    id: 1,
    size: [360, 520],
    properties: {},
    flags: {},
    inputs: [],
    outputs: [{ name: 'images' }, { name: 'count' }],
    widgets,
    graph: {
      links: {},
      beforeChange: () => calls.push('before'),
      afterChange: () => calls.push('after'),
      setDirtyCanvas() {}
    },
    addDOMWidget(name, type, element) {
      this.panel = element
      return { name, type, element, options: {} }
    },
    addOutput(name, type) {
      this.outputs.push({ name, type, links: [] })
    },
    setSize(size) {
      this.size = size
    },
    setDirtyCanvas() {},
    computeSize: () => [360, 520]
  })
  node.onNodeCreated()
  const draw = node.onDrawBackground
  node.draws = 0
  node.onDrawBackground = function () {
    node.draws += 1
    return draw?.apply(this, arguments)
  }
  const widget = (name) => widgets.find((entry) => entry.name === name)
  return { node, calls, widget }
}

function descendants(element, matches, found = []) {
  if (matches(element)) found.push(element)
  for (const child of element.children ?? []) descendants(child, matches, found)
  return found
}

const cards = (node) => descendants(node.panel, (element) => element.dataset?.path)
const audioRows = (node) => descendants(node.panel, (element) => element.dataset?.denoAudioId)

for (const h3 of [false, true]) {
  test(`setting image_paths from code renders the ${h3 ? 'H3' : 'Multi Image'} loader's cards without a draw`, () => {
    const { node, widget } = makeLoader({ h3 })
    widget('image_paths').value = 'a.png\nb.png'
    assert.deepEqual(cards(node).map((card) => card.dataset.path), ['a.png', 'b.png'])
    assert.equal(node.draws, 0)
  })
}

test('setting audio_sources from code gives the H3 loader its rows and outputs without a draw', async () => {
  const { node, widget } = makeLoader({ h3: true })
  await Promise.resolve()
  widget('audio_sources').value = TWO_AUDIO_ROWS
  assert.equal(audioRows(node).length, 2)
  assert.equal(node.outputs.length, 4)
  assert.equal(node.draws, 0)
})

test('a panel commit renders the rows once', async () => {
  const { node, widget } = makeLoader({ h3: true })
  await Promise.resolve()
  widget('audio_sources').value = TWO_AUDIO_ROWS
  const list = descendants(node.panel, (element) => element.dataset?.denoAudioList)[0]
  const replace = list.replaceChildren
  let renders = 0
  list.replaceChildren = function () {
    renders += 1
    return replace.apply(this, arguments)
  }
  const [toggle] = descendants(node.panel, (element) => element.dataset?.denoAudioUse)
  toggle.onclick()
  assert.equal(JSON.parse(widget('audio_sources').value)[0].enabled, false)
  assert.equal(renders, 1)
})

test('a card toggle on core-style widgets is still one undo step', () => {
  const { node, calls, widget } = makeLoader()
  widget('image_paths').value = 'a.png\nb.png'
  calls.length = 0
  cards(node)[0].onclick(new Event('click', { cancelable: true }))
  assert.equal(widget('disabled_image_paths').value, 'a.png')
  assert.deepEqual(calls, ['before', 'after'])
})
