import assert from 'node:assert/strict'
import { test } from 'node:test'

import { loraRowItems, loraRowsEntry } from '../../web/rgthree-comfy/powerLoraRows.js'

/** rgthree's shared_utils.js moveArrayItem at bc48c6a. */
function moveArrayItem(arr, itemOrFrom, to) {
  const from = typeof itemOrFrom === 'number' ? itemOrFrom : arr.indexOf(itemOrFrom)
  arr.splice(to, 0, arr.splice(from, 1)[0])
}

function loader(...loras) {
  const events = []
  const canvas = {
    emitBeforeChange: () => events.push('before'),
    emitAfterChange: () => events.push('after')
  }
  const node = {
    widgets: [
      { name: 'divider' },
      { name: 'PowerLoraLoaderHeaderWidget' },
      ...loras.map((lora, index) => ({ name: `lora_${index + 1}`, value: { on: true, lora, strength: 1 } })),
      { name: 'divider' },
      { name: '➕ Add Lora' }
    ],
    setDirtyCanvas: () => events.push('dirty'),
    removeWidget(widget) {
      const index = this.widgets.indexOf(widget)
      if (index === -1) throw new Error('Widget not found on this node')
      this.widgets.splice(index, 1)
    }
  }
  const names = () => node.widgets.map((widget) => widget.name)
  const row = (lora) => node.widgets.find((widget) => widget.value?.lora === lora)
  const item = (lora, content) =>
    loraRowItems(node, row(lora), canvas, moveArrayItem).find((entry) => entry?.content.includes(content))
  return { node, canvas, events, names, row, item }
}

test('lists each lora row, in order, with its on/off state', () => {
  const { node, canvas, row } = loader('a.safetensors', 'b.safetensors')
  row('b.safetensors').value.on = false
  const entry = loraRowsEntry(node, canvas, moveArrayItem)
  assert.equal(entry.content, 'LoRA rows')
  assert.deepEqual(
    entry.submenu.options.map((option) => option.content),
    ['1. a.safetensors (on)', '2. b.safetensors (off)']
  )
  assert.deepEqual(
    entry.submenu.options[1].submenu.options.map((option) => option?.content ?? null),
    ['ℹ️ Show Info', null, '🟢 Toggle On', '⬆️ Move Up', '⬇️ Move Down', '🗑️ Remove']
  )
})

test('gives no node menu entry without lora rows', () => {
  const { node, canvas } = loader()
  assert.equal(loraRowsEntry(node, canvas, moveArrayItem), undefined)
})

test('toggles only its own row, as one canvas change', () => {
  const { item, row, events } = loader('a', 'b')
  item('b', 'Toggle').callback()
  assert.equal(row('a').value.on, true)
  assert.equal(row('b').value.on, false)
  assert.deepEqual(events, ['before', 'dirty', 'after'])
})

test('each row change is one canvas change', () => {
  for (const content of ['Move Up', 'Move Down', 'Remove']) {
    const { item, events } = loader('a', 'b', 'c')
    item('b', content).callback()
    assert.deepEqual(events, ['before', 'dirty', 'after'], content)
  }
})

test('a row menu built before its row was removed changes nothing', () => {
  const { node, canvas, row, names } = loader('a', 'b')
  const b = row('b')
  const stale = loraRowItems(node, b, canvas, moveArrayItem)
  loraRowItems(node, b, canvas, moveArrayItem).find((entry) => entry?.content.includes('Remove')).callback()
  stale.find((entry) => entry?.content.includes('Remove')).callback()
  assert.deepEqual(names(), ['divider', 'PowerLoraLoaderHeaderWidget', 'lora_1', 'divider', '➕ Add Lora'])
})

test('a row menu built before its row was toggled elsewhere does what its label says', () => {
  const { node, canvas, row } = loader('a')
  const staleOff = loraRowItems(node, row('a'), canvas, moveArrayItem).find((entry) => entry?.content.includes('Toggle'))
  loraRowItems(node, row('a'), canvas, moveArrayItem).find((entry) => entry?.content.includes('Toggle')).callback()
  staleOff.callback()
  assert.equal(staleOff.content, '⚫ Toggle Off')
  assert.equal(row('a').value.on, false)
})

test('a row menu built before another row was removed moves among the rows now present', () => {
  const { node, canvas, row, names } = loader('a', 'b', 'c')
  const staleUp = loraRowItems(node, row('c'), canvas, moveArrayItem).find((entry) => entry?.content.includes('Move Up'))
  loraRowItems(node, row('a'), canvas, moveArrayItem).find((entry) => entry?.content.includes('Remove')).callback()
  staleUp.callback()
  assert.deepEqual(names().slice(2, 4), ['lora_3', 'lora_2'])
})

test('moves its row up or down among the lora rows only', () => {
  const { item, names } = loader('a', 'b', 'c')
  assert.equal(item('a', 'Move Up').disabled, true)
  assert.equal(item('c', 'Move Down').disabled, true)
  assert.equal(item('b', 'Move Up').disabled, false)
  item('b', 'Move Up').callback()
  assert.deepEqual(names().slice(2, 5), ['lora_2', 'lora_1', 'lora_3'])
  item('b', 'Move Down').callback()
  assert.deepEqual(names().slice(2, 5), ['lora_1', 'lora_2', 'lora_3'])
})

test('removes only its own row', () => {
  const { item, names } = loader('a', 'b', 'c')
  item('b', 'Remove').callback()
  assert.deepEqual(names(), ['divider', 'PowerLoraLoaderHeaderWidget', 'lora_1', 'lora_3', 'divider', '➕ Add Lora'])
})

test('the node menu entry runs the same row callbacks', () => {
  const { node, canvas, row } = loader('a', 'b')
  const toggleB = loraRowsEntry(node, canvas, moveArrayItem).submenu.options[1].submenu.options[2]
  toggleB.callback()
  assert.equal(row('b').value.on, false)
  assert.equal(row('a').value.on, true)
})

test('shows its own row\'s info without making a canvas change', () => {
  const { item, row, events } = loader('a', 'b')
  const shown = []
  row('b').showLoraInfoDialog = () => shown.push('b')
  item('b', 'Show Info').callback()
  assert.deepEqual(shown, ['b'])
  assert.deepEqual(events, [])
})
