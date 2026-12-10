import assert from 'node:assert/strict'
import { test } from 'node:test'

import { stubModules } from './stubModules.mjs'

const extensions = []
globalThis.powerLoraAloneTest = { app: { registerExtension: (extension) => extensions.push(extension) } }
stubModules({ paths: { '/scripts/app.js': 'export const app = globalThis.powerLoraAloneTest.app' } })

test("loads and registers with none of rgthree's modules served, as when rgthree-comfy isn't installed", async () => {
  await import('../../web/rgthree-comfy/power_lora_loader.js')
  assert.deepEqual(
    extensions.map((extension) => extension.name),
    ['Comfy.Compat.rgthree-comfy.powerLoraLoader']
  )
})
