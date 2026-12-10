import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  listenForUpstreamExecution,
  stopListeningForUpstreamExecution
} from '../../web/comfyui-rmbg/upstreamExecuted.js'

class Graph {
  constructor(root) {
    this.rootGraph = root ?? this
    this.nodes = new Map()
    this.links = new Map()
  }

  add(node) {
    this.nodes.set(String(node.id), node)
    node.graph = this
    return node
  }

  link(id, origin, target, inputName) {
    this.links.set(id, { id, origin_id: origin.id })
    target.inputs.find((input) => input.name === inputName).link = id
  }

  getNodeById(id) {
    return this.nodes.get(String(id)) ?? null
  }

  getLink(id) {
    return this.links.get(id)
  }

  resolveSubgraphIdPath(ids) {
    let graph = this.rootGraph
    return ids.map((id) => {
      const node = graph.getNodeById(id)
      if (!node?.subgraph) throw new Error(`no subgraph node ${id}`)
      graph = node.subgraph
      return node
    })
  }
}

function canvas(id) {
  return {
    id,
    inputs: [
      { name: 'Background', link: null },
      { name: 'layer_1', link: null },
      { name: 'layer_2', link: null }
    ]
  }
}

function rootWithCanvas() {
  const root = new Graph()
  const node = root.add(canvas(3))
  root.link(1, root.add({ id: 7 }), node, 'Background')
  root.link(2, root.add({ id: 8 }), node, 'layer_1')
  return { root, node }
}

function listen(node, api, reloaded, label = '') {
  listenForUpstreamExecution(node, api, (name) => reloaded.push(label + name))
}

function executed(api, node, display_node) {
  api.dispatchEvent(new CustomEvent('executed', { detail: { node, display_node } }))
}

test('another node executing does not touch the Canvas', () => {
  const api = new EventTarget()
  const { node } = rootWithCanvas()
  const reloaded = []
  listen(node, api, reloaded)
  executed(api, '99')
  executed(api, '3')
  executed(api, undefined)
  assert.deepEqual(reloaded, [])
  stopListeningForUpstreamExecution(node, api)
})

test('the node feeding an input reloads only that input', () => {
  const api = new EventTarget()
  const { node } = rootWithCanvas()
  const reloaded = []
  listen(node, api, reloaded)
  executed(api, '8')
  executed(api, '7')
  assert.deepEqual(reloaded, ['layer_1', 'Background'])
  stopListeningForUpstreamExecution(node, api)
})

test('inside a subgraph, the upstream node in the same subgraph reloads, a same-numbered root node does not', () => {
  const api = new EventTarget()
  const root = new Graph()
  const subgraph = new Graph(root)
  const node = subgraph.add(canvas(3))
  subgraph.link(1, subgraph.add({ id: 5 }), node, 'Background')
  root.add({ id: 12, subgraph })
  root.add({ id: 13, subgraph })
  root.add({ id: 5 })
  const reloaded = []
  listen(node, api, reloaded)

  executed(api, '5')
  executed(api, '12:99')
  executed(api, '40:5')
  assert.deepEqual(reloaded, [])

  executed(api, '12:5')
  executed(api, '13:5')
  assert.deepEqual(reloaded, ['Background', 'Background'])
  stopListeningForUpstreamExecution(node, api)
})

test('adding and removing twice leaves one listener, then none', () => {
  const api = new EventTarget()
  const { node } = rootWithCanvas()
  const reloaded = []
  listen(node, api, reloaded)
  listen(node, api, reloaded, 'again ')
  executed(api, '7')
  assert.deepEqual(reloaded, ['Background'])

  stopListeningForUpstreamExecution(node, api)
  stopListeningForUpstreamExecution(node, api)
  executed(api, '7')
  assert.deepEqual(reloaded, ['Background'])

  listen(node, api, reloaded)
  executed(api, '7')
  assert.deepEqual(reloaded, ['Background', 'Background'])
  stopListeningForUpstreamExecution(node, api)
})

test('each Canvas acts only on its own inputs', () => {
  const api = new EventTarget()
  const { root, node: first } = rootWithCanvas()
  const second = root.add(canvas(4))
  root.link(5, root.add({ id: 9 }), second, 'Background')
  const reloaded = []
  listen(first, api, reloaded, 'first ')
  listen(second, api, reloaded, 'second ')
  executed(api, '9')
  assert.deepEqual(reloaded, ['second Background'])
  stopListeningForUpstreamExecution(first, api)
  stopListeningForUpstreamExecution(second, api)
})
