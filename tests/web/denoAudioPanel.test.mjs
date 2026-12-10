import assert from 'node:assert/strict'
import { test } from 'node:test'

import { FakeElement, installFakeDocument } from './denoFakeDom.mjs'

installFakeDocument()
const windowListeners = []
globalThis.window = {
  location: { href: 'http://localhost/', origin: 'http://localhost' },
  addEventListener: (type) => windowListeners.push(type),
  removeEventListener() {}
}
globalThis.CSS = { escape: (value) => value }

const { setupH3AudioPanel } = await import(
  '../../web/comfyui-deno-custom-nodes/h3_audio_panel.js'
)

const ROW_HEIGHT = 40

async function mountPanel() {
  const audioSources = {
    name: 'audio_sources',
    value: JSON.stringify([
      { id: 'first', path: 'a.wav', enabled: true },
      { id: 'second', path: 'b.wav', enabled: true }
    ])
  }
  const node = {
    id: 1,
    properties: {},
    widgets: [audioSources],
    outputs: [{ name: 'images' }, { name: 'count' }],
    graph: { links: {} },
    addOutput(name, type) {
      this.outputs.push({ name, type, links: [] })
    },
    setDirtyCanvas() {}
  }
  const container = new FakeElement('div')
  setupH3AudioPanel(node, container, {
    app: {},
    api: { apiURL: (path) => path, fetchApi: () => new Promise(() => {}) },
    createActionButton: (label) => Object.assign(new FakeElement('button'), { textContent: label }),
    gallery: new FakeElement('div')
  })
  await Promise.resolve()
  const section = container.querySelector('[data-deno-h3-audio-panel]')
  const list = section.querySelector('[data-deno-audio-list]')
  list.children.forEach((row, index) => {
    row.getBoundingClientRect = () => ({
      top: index * ROW_HEIGHT,
      bottom: (index + 1) * ROW_HEIGHT,
      height: ROW_HEIGHT
    })
  })
  const [handle] = section.querySelectorAll('[data-deno-audio-reorder]')
  const order = () => JSON.parse(audioSources.value).map((row) => row.id)
  return { node, section, handle, order }
}

function pointer(type, clientY, extra = {}) {
  return Object.assign(new Event(type, { cancelable: true }), {
    pointerId: 7,
    button: 0,
    clientY,
    ...extra
  })
}

test('mounting the panel adds no listener on window', async () => {
  await mountPanel()
  assert.deepEqual(windowListeners, [])
})

test('a row drag holds pointer capture on its handle and commits on release', async () => {
  const { handle, order } = await mountPanel()
  handle.onpointerdown(pointer('pointerdown', 10))
  assert.equal(handle.capturedPointer, 7)
  handle.dispatchEvent(pointer('pointermove', 70))
  handle.dispatchEvent(pointer('pointerup', 70))
  assert.deepEqual(order(), ['second', 'first'])
  assert.equal(handle.capturedPointer, null)
})

test('Escape on the panel cancels the drag and releases the pointer', async () => {
  const { section, handle, order } = await mountPanel()
  handle.onpointerdown(pointer('pointerdown', 10))
  handle.dispatchEvent(pointer('pointermove', 70))
  section.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' }))
  assert.equal(handle.capturedPointer, null)
  handle.dispatchEvent(pointer('pointerup', 70))
  assert.deepEqual(order(), ['first', 'second'])
})

test('losing pointer capture or a pointercancel ends the drag without a reorder', async () => {
  for (const ending of ['lostpointercapture', 'pointercancel']) {
    const { handle, order } = await mountPanel()
    handle.onpointerdown(pointer('pointerdown', 10))
    handle.dispatchEvent(pointer('pointermove', 70))
    handle.dispatchEvent(pointer(ending, 70))
    handle.dispatchEvent(pointer('pointerup', 70))
    assert.deepEqual(order(), ['first', 'second'], ending)
  }
})

function allText(element) {
  return [element.textContent, ...element.children.map(allText)].join(' ')
}

function connectBothRowsTo(node, target) {
  node.outputs[2].links = [1]
  node.outputs[3].links = [2]
  node.graph.links = {
    1: { origin_id: node.id, origin_slot: 2, target_id: 9 },
    2: { origin_id: node.id, origin_slot: 3, target_id: 9 }
  }
  node.graph.getNodeById = (id) => (id === 9 ? target : null)
  node.onConnectionsChange()
}

test('the connection note checks an original or a stand-in H3 Reference to Video', async () => {
  for (const type of ['DenoMiniMaxH3ReferenceToVideo', 'DenoMiniMaxH3ReferenceToVideo (Compat)']) {
    const { node, section } = await mountPanel()
    connectBothRowsTo(node, {
      type,
      inputs: [
        { name: 'ref_audios.ref_audio_0', link: 1 },
        { name: 'ref_audios.ref_audio_1', link: 2 },
        { name: 'audio_vae', link: null }
      ]
    })
    assert.match(allText(section), /Connect audio_vae to this H3/, type)
  }
})
