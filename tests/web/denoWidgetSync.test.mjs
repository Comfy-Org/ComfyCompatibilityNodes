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
  fetchApi: (path, options) =>
    path === '/upload/image'
      ? Promise.resolve({ status: 200, json: async () => ({ name: options.body.get('image').name }) })
      : new Promise(() => {})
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
  Object.assign(globalThis.__denoTestApp.canvas, {
    emitBeforeChange: () => calls.push(['before', state()]),
    emitAfterChange: () => calls.push(['after', state()])
  })
  const state = () =>
    JSON.stringify([
      node.widgets.map((widget) => widget.value),
      node.outputs.map((output) => [output.name, output.label]),
      node.properties
    ])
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
  const steps = () => calls.map(([event]) => event)
  const changed = () => calls.length === 2 && calls[0][1] !== calls[1][1]
  const settled = async () => {
    await nextTask()
    return calls.at(-1)?.[1] === state()
  }
  return { node, steps, changed, settled, widget }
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

const PANEL_EDITS = {
  toggle: (element) => element.dataset?.denoAudioUse,
  remove: (element) => element.getAttribute?.('aria-label') === 'Remove audio'
}

for (const [name, button] of Object.entries(PANEL_EDITS)) {
  test(`a panel ${name} is one undo step`, async () => {
    const { node, steps, changed, settled, widget } = makeLoader({ h3: true })
    await Promise.resolve()
    widget('audio_sources').value = TWO_AUDIO_ROWS
    descendants(node.panel, button)[0].onclick()
    assert.deepEqual(steps(), ['before', 'after'])
    assert.ok(changed(), 'the edit lands between the two events')
    assert.ok(await settled(), 'nothing changes after the step closes')
  })
}

test('a card toggle on core-style widgets is still one undo step', () => {
  const { node, steps, changed, widget } = makeLoader()
  widget('image_paths').value = 'a.png\nb.png'
  cards(node)[0].onclick(new Event('click', { cancelable: true }))
  assert.equal(widget('disabled_image_paths').value, 'a.png')
  assert.deepEqual(steps(), ['before', 'after'])
  assert.ok(changed(), 'the edit lands between the two events')
})

const lines = (value) => value.split('\n').filter(Boolean)
const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0))

function watchRenders(node, widget) {
  const grid = cards(node)[0].parentElement
  const replace = grid.replaceChildren
  const consistent = []
  grid.replaceChildren = function () {
    const paths = new Set(lines(widget('image_paths').value))
    consistent.push(lines(widget('disabled_image_paths').value).every((path) => paths.has(path)))
    return replace.apply(this, arguments)
  }
  return consistent
}

const EDITS = {
  async add({ node }) {
    const file = new File(['image'], 'd.png', { type: 'image/png' })
    node.panel.dispatchEvent(Object.assign(new Event('drop', { cancelable: true }), { dataTransfer: { files: [file] } }))
    await nextTask()
    return ['a.png\nb.png\nc.png\nd.png', 'b.png']
  },
  async remove({ node }) {
    const card = cards(node).find((entry) => entry.dataset.path === 'b.png')
    descendants(card, (element) => element.title === 'Remove')[0].onclick(new Event('click'))
    return ['a.png\nc.png', '']
  },
  async reorder({ node }) {
    const [first, , third] = cards(node)
    third.dispatchEvent(new Event('dragstart'))
    await nextTask()
    first.dispatchEvent(Object.assign(new Event('dragover', { cancelable: true }), { clientX: -1, clientY: 0 }))
    third.dispatchEvent(new Event('dragend'))
    return ['c.png\na.png\nb.png', 'b.png']
  }
}

for (const [name, edit] of Object.entries(EDITS)) {
  test(`a card ${name} renders once, never half-written, as one undo step`, async () => {
    const loader = makeLoader()
    loader.widget('image_paths').value = 'a.png\nb.png\nc.png'
    loader.widget('disabled_image_paths').value = 'b.png'
    const renders = watchRenders(loader.node, loader.widget)
    const expected = await edit(loader)
    assert.deepEqual([loader.widget('image_paths').value, loader.widget('disabled_image_paths').value], expected)
    assert.deepEqual(renders, [true])
    assert.deepEqual(loader.steps(), ['before', 'after'])
    assert.ok(loader.changed(), 'the edit lands between the two events')
    assert.ok(await loader.settled(), 'nothing changes after the step closes')
  })
}

test('a card clear is one undo step', () => {
  const loader = makeLoader()
  loader.widget('image_paths').value = 'a.png\nb.png'
  descendants(loader.node.panel, (element) => element.textContent === 'Clear')[0].onclick()
  assert.equal(loader.widget('image_paths').value, '')
  assert.deepEqual(loader.steps(), ['before', 'after'])
  assert.ok(loader.changed(), 'the edit lands between the two events')
})

const LATE_SIZE_HINT = { todo: 'the size hint is written after the step closes' }

test('nothing changes after a card clear closes its step', LATE_SIZE_HINT, async () => {
  const loader = makeLoader()
  loader.widget('image_paths').value = 'a.png\nb.png'
  descendants(loader.node.panel, (element) => element.textContent === 'Clear')[0].onclick()
  assert.ok(await loader.settled())
})
