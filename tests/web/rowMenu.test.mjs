import assert from 'node:assert/strict'
import { test } from 'node:test'

import { rowsSubmenu } from '../../web/shared/rowMenu.js'

const rows = [{ name: 'lora_1' }, { name: 'lora_2' }]
const toggled = []
const entry = rowsSubmenu({
  title: 'LoRA rows',
  rows,
  rowLabel: (row, index) => `${index + 1}. ${row.name}`,
  rowItems: (row) => [
    { content: 'Toggle', callback: () => toggled.push(row.name) },
    null,
    { content: 'Move Up', disabled: row === rows[0] }
  ]
})

test('lists each row as a submenu of its own menu items', () => {
  assert.equal(entry.content, 'LoRA rows')
  assert.equal(entry.has_submenu, true)
  assert.deepEqual(
    entry.submenu.options.map((option) => [option.content, option.has_submenu]),
    [
      ['1. lora_1', true],
      ['2. lora_2', true]
    ]
  )
  assert.deepEqual(
    entry.submenu.options[0].submenu.options.map((item) => item && [item.content, item.disabled]),
    [['Toggle', undefined], null, ['Move Up', true]]
  )
})

test('runs the row menu callback for the row it was built for', () => {
  entry.submenu.options[1].submenu.options[0].callback()
  assert.deepEqual(toggled, ['lora_2'])
})

test('gives no entry for a node without rows', () => {
  assert.equal(
    rowsSubmenu({ title: 'LoRA rows', rows: [], rowLabel: String, rowItems: () => [] }),
    undefined
  )
})
