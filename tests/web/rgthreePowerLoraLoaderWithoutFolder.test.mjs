import assert from 'node:assert/strict'
import { test } from 'node:test'

import { TYPE, loadStandIn } from './rgthreeStandIn.mjs'

const { errors, newNode } = await loadStandIn({ rgthreeFolderLoaded: false })

test("without rgthree's folder loaded, the stand-in is left as ComfyUI builds it and the console names what is missing", () => {
  assert.equal(errors.length, 1)
  assert.match(errors[0], new RegExp(`^${TYPE.replace(/[()]/g, '\\$&')}: left as ComfyUI builds it`))
  assert.match(errors[0], /rgthree\.js rgthree\.loadingApiJson, utils\.js addConnectionLayoutSupport/)
  assert.equal(newNode().widgets, undefined)
})
