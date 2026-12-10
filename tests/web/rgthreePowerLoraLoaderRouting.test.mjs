import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ROWS, loadStandIn, recordingContext, rowWidgets } from './rgthreeStandIn.mjs'

const { menus, newNode, loadedNode } = await loadStandIn({ rgthreeFolderLoaded: true })

function spy(target, name) {
  const seen = []
  const original = target[name]
  target[name] = function (...args) {
    seen.push(args)
    return original.apply(this, args)
  }
  return seen
}

const header = (node) => node.widgets.find((widget) => widget.name === 'PowerLoraLoaderHeaderWidget')

test('the header draws only when node.hasLoraWidgets() says there are rows', () => {
  const node = loadedNode()
  node.hasLoraWidgets = () => false
  const context = recordingContext()
  header(node).draw(context, node, node.size[0], 0, 20)
  assert.deepEqual(context.drawn, [])
})

test('the header toggle goes through node.toggleAllLoras and node.allLorasState', () => {
  const node = loadedNode()
  const toggles = spy(node, 'toggleAllLoras')
  const states = spy(node, 'allLorasState')
  const widget = header(node)
  widget.draw(recordingContext(), node, node.size[0], 0, 20)
  const [x] = widget.hitAreas.toggle.bounds
  widget.mouse({ type: 'pointerdown' }, [x + 1, 10], node)
  assert.equal(toggles.length, 1)
  assert.equal(states.length, 2)
})

test('configure adds its rows and the other widgets through the node', () => {
  const node = newNode()
  const rows = spy(node, 'addNewLoraWidget')
  const others = spy(node, 'addNonLoraWidgets')
  node.configure({ id: 1, widgets_values: [{}, {}, ...ROWS, {}, ''] })
  assert.equal(rows.length, ROWS.length)
  assert.equal(others.length, 1)
})

test('a new node adds its widgets through addNonLoraWidgets', () => {
  const proto = Object.getPrototypeOf(newNode())
  const original = proto.addNonLoraWidgets
  const seen = spy(proto, 'addNonLoraWidgets')
  try {
    newNode()
  } finally {
    proto.addNonLoraWidgets = original
  }
  assert.equal(seen.length, 1)
})

test('Add Lora goes through node.showLoraChooser and node.addNewLoraWidget', async () => {
  const node = loadedNode()
  const choosers = spy(node, 'showLoraChooser')
  const rows = spy(node, 'addNewLoraWidget')
  menus.length = 0
  node.widgets.at(-1).mouseClickCallback({})
  await new Promise((resolve) => setImmediate(resolve))
  menus.at(-1).options.callback('a.safetensors')
  assert.equal(choosers.length, 1)
  assert.deepEqual(rows, [['a.safetensors']])
})

test("clicking a row's lora goes through node.showLoraChooser", () => {
  const node = loadedNode()
  node.size[0] = 400
  const choosers = spy(node, 'showLoraChooser')
  const [row] = rowWidgets(node)
  row.draw(recordingContext(), node, node.size[0], 0, 20)
  const [x] = row.hitAreas.lora.bounds
  row.mouse({ type: 'pointerdown' }, [x + 1, 10], node)
  row.mouse({ type: 'pointerup' }, [x + 1, 10], node)
  assert.equal(choosers.length, 1)
})

test('the help dialog and the help menu item read node.getHelp', () => {
  const node = loadedNode()
  const helps = spy(node, 'getHelp')
  node.onKeyDown({ key: '?' })
  node.getExtraMenuOptions({}, [])
  assert.equal(helps.length, 2)
})
