import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  listenForUpstreamExecution,
  stopListeningForUpstreamExecution
} from '../../web/comfyui-rmbg/upstreamExecuted.js'

function graphWith(links) {
  const byId = new Map(links.map((link) => [link.id, link]))
  return { getLink: (id) => byId.get(id) }
}

function canvasNode() {
  return {
    graph: graphWith([
      { id: 1, origin_id: 7 },
      { id: 2, origin_id: 8 }
    ]),
    inputs: [
      { name: 'Background', link: 1 },
      { name: 'layer_1', link: 2 },
      { name: 'layer_2', link: null }
    ]
  }
}

function executed(api, node) {
  api.dispatchEvent(new CustomEvent('executed', { detail: { node } }))
}

test('another node executing does not touch the Canvas', () => {
  const api = new EventTarget()
  const node = canvasNode()
  const reloaded = []
  listenForUpstreamExecution(node, api, (name) => reloaded.push(name))
  executed(api, '99')
  executed(api, undefined)
  assert.deepEqual(reloaded, [])
  stopListeningForUpstreamExecution(node, api)
})

test('the node feeding an input reloads only that input, by string or number id', () => {
  const api = new EventTarget()
  const node = canvasNode()
  const reloaded = []
  listenForUpstreamExecution(node, api, (name) => reloaded.push(name))
  executed(api, '8')
  executed(api, 7)
  assert.deepEqual(reloaded, ['layer_1', 'Background'])
  stopListeningForUpstreamExecution(node, api)
})

test('adding and removing twice leaves one listener, then none', () => {
  const api = new EventTarget()
  const node = canvasNode()
  const reloaded = []
  listenForUpstreamExecution(node, api, (name) => reloaded.push(name))
  listenForUpstreamExecution(node, api, (name) => reloaded.push(`again ${name}`))
  executed(api, '7')
  assert.deepEqual(reloaded, ['Background'])

  stopListeningForUpstreamExecution(node, api)
  stopListeningForUpstreamExecution(node, api)
  executed(api, '7')
  assert.deepEqual(reloaded, ['Background'])

  listenForUpstreamExecution(node, api, (name) => reloaded.push(name))
  executed(api, '7')
  assert.deepEqual(reloaded, ['Background', 'Background'])
  stopListeningForUpstreamExecution(node, api)
})

test('each Canvas acts only on its own inputs', () => {
  const api = new EventTarget()
  const first = canvasNode()
  const second = { graph: graphWith([{ id: 5, origin_id: 9 }]), inputs: [{ name: 'Background', link: 5 }] }
  const reloaded = []
  listenForUpstreamExecution(first, api, (name) => reloaded.push(`first ${name}`))
  listenForUpstreamExecution(second, api, (name) => reloaded.push(`second ${name}`))
  executed(api, '9')
  assert.deepEqual(reloaded, ['second Background'])
  stopListeningForUpstreamExecution(first, api)
  stopListeningForUpstreamExecution(second, api)
})
