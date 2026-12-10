import assert from 'node:assert/strict'
import { test } from 'node:test'

import { installNodeImagePaste } from '../../web/comfyui-deno-custom-nodes/image_paste.js'

function pasteEvent(items) {
  const event = new Event('paste', { cancelable: true })
  Object.defineProperty(event, 'clipboardData', { value: { items } })
  return event
}

const image = { name: 'pasted.png' }
const imageItem = { kind: 'file', type: 'image/png', getAsFile: () => image }
const nodeDataItem = { kind: 'string', type: 'text/plain', getAsFile: () => null }

function setup(...ids) {
  const target = new EventTarget()
  let selected = {}
  const pasted = []
  const nodes = ids.map((id) => {
    const node = { id, graph: null }
    installNodeImagePaste(node, {
      target,
      selectedNodes: () => selected,
      onImages: (files) => pasted.push([id, ...files])
    })
    return node
  })
  const add = (node) => {
    node.graph = {}
    node.onAdded({})
  }
  const select = (...picked) => {
    selected = Object.fromEntries(picked.map((node) => [node.id, node]))
  }
  const paste = (items) => {
    const event = pasteEvent(items)
    let reachedCanvas = false
    target.addEventListener('paste', () => (reachedCanvas = true), { once: true })
    target.dispatchEvent(event)
    return { prevented: event.defaultPrevented, reachedCanvas }
  }
  return { nodes, add, select, paste, pasted }
}

test('an image paste with the loader selected loads it', () => {
  const { nodes: [loader], add, select, paste, pasted } = setup(1)
  add(loader)
  select(loader)
  assert.deepEqual(paste([imageItem]), { prevented: true, reachedCanvas: false })
  assert.deepEqual(pasted, [[1, image]])
})

test('a paste with nothing selected leaves the loader and the event alone', () => {
  const { nodes: [loader], add, paste, pasted } = setup(1)
  add(loader)
  assert.deepEqual(paste([imageItem]), { prevented: false, reachedCanvas: true })
  assert.deepEqual(pasted, [])
})

test('a node paste on the canvas is not prevented with the loader selected', () => {
  const { nodes: [loader], add, select, paste, pasted } = setup(1)
  add(loader)
  select(loader)
  assert.deepEqual(paste([nodeDataItem]), { prevented: false, reachedCanvas: true })
  assert.deepEqual(pasted, [])
})

test('with two loaders only the selected one takes the image', () => {
  const { nodes: [first, second], add, select, paste, pasted } = setup(1, 2)
  add(first)
  add(second)
  select(second)
  paste([imageItem])
  assert.deepEqual(pasted, [[2, image]])
})

test('with both loaders selected neither takes the image', () => {
  const { nodes: [first, second], add, select, paste, pasted } = setup(1, 2)
  add(first)
  add(second)
  select(first, second)
  assert.deepEqual(paste([imageItem]), { prevented: false, reachedCanvas: true })
  assert.deepEqual(pasted, [])
})

test('the loader listens only while it is in a graph', () => {
  const { nodes: [loader], add, select, paste, pasted } = setup(1)
  select(loader)
  paste([imageItem])
  add(loader)
  loader.onRemoved()
  paste([imageItem])
  assert.deepEqual(pasted, [])
})
