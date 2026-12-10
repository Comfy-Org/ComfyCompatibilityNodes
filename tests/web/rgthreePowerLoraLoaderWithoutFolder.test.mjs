import assert from 'node:assert/strict'
import { test } from 'node:test'

import { TYPE, loadStandIn } from './rgthreeStandIn.mjs'

const { errors, newNode } = await loadStandIn({ rgthreeFolderLoaded: false })

const ROW = { on: true, lora: 'a.safetensors', strength: 0.5 }

test("without rgthree's folder loaded, the console names what is missing", () => {
  assert.equal(errors.length, 1)
  assert.match(errors[0], new RegExp(`^${TYPE.replace(/[()]/g, '\\$&')}: keeps its rows unedited`))
  assert.match(errors[0], /rgthree\.js rgthree\.loadingApiJson, utils\.js addConnectionLayoutSupport/)
})

test("without rgthree's folder, a loaded node keeps each row as lora_N and says rgthree is missing or changed", () => {
  const node = newNode()
  node.configure({ id: 1, widgets_values: [{}, { type: 'PowerLoraLoaderHeaderWidget' }, ROW, { ...ROW, on: false }, {}, ''] })
  node.configure({ id: 1, widgets_values: [{}, ROW, { ...ROW, on: false }, {}, ''] })
  const [marker, ...rows] = node.widgets
  assert.match(marker.name, /rgthree-comfy is missing or changed: .*API JSON rows dropped/)
  assert.equal(marker.serialize, false)
  assert.equal(marker.options.serialize, false)
  assert.deepEqual(rows.map((widget) => [widget.name, widget.value]), [['lora_1', ROW], ['lora_2', { ...ROW, on: false }]])
  assert.equal(node.serialize_widgets, true)
})
