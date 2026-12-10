import assert from 'node:assert/strict'
import { test } from 'node:test'

import { stubModules } from './stubModules.mjs'

const BASE = 'http://comfy.test/prefix'
const LOADED = [
  '/extensions/ComfyCompatibilityNodes/compatExtension.js',
  '/extensions/rgthree-comfy/rgthree.js',
  '/extensions/rgthree-comfy/services/config_service.js',
  '/extensions/Comfy%20Mx%20Toolkit/mx.js'
]
const extensions = [...LOADED]
const imported = (entry) => `export const url = ${JSON.stringify(BASE + entry)}`

globalThis.originalModuleTest = {
  api: { getExtensions: async () => extensions, fileURL: (path) => BASE + path }
}
stubModules({
  paths: { '/scripts/api.js': 'export const api = globalThis.originalModuleTest.api' },
  urls: Object.fromEntries(LOADED.map((entry) => [BASE + entry, imported(entry)]))
})
const { originalModule } = await import('../../web/compatExtension.js')

test("imports the original's module by the URL the extension loader used", async () => {
  const module = await originalModule(['rgthree-comfy'], 'services/config_service.js')
  assert.equal(module.url, BASE + '/extensions/rgthree-comfy/services/config_service.js')
})

test('finds the folder by any of its names, quoted or in any case', async () => {
  const module = await originalModule(['comfyui-mxtoolkit', 'comfy mx toolkit'], 'mx.js')
  assert.equal(module.url, BASE + '/extensions/Comfy%20Mx%20Toolkit/mx.js')
})

test("is null when the original's folder or file isn't loaded", async () => {
  assert.equal(await originalModule(['comfyui-mxtoolkit'], 'mx.js'), null)
  assert.equal(await originalModule(['rgthree-comfy'], 'utils.js'), null)
})

test('is null when the extension list cannot be read', async () => {
  const { getExtensions } = globalThis.originalModuleTest.api
  globalThis.originalModuleTest.api.getExtensions = async () => {
    throw new Error('offline')
  }
  try {
    assert.equal(await originalModule(['rgthree-comfy'], 'rgthree.js'), null)
  } finally {
    globalThis.originalModuleTest.api.getExtensions = getExtensions
  }
})

for (const file of ['', '/rgthree.js', '../rgthree.js', 'a/../rgthree.js', './rgthree.js', 'a//b.js',
  'https://cdn.example/x.js', 'data:text/javascript,1', 'rgthree.js?v=2', 'rgthree.js#x', 'a\\b.js', null]) {
  test(`throws for the file ${JSON.stringify(file)}`, () => {
    assert.throws(() => originalModule(['rgthree-comfy'], file), /not a plain path/)
  })
}

for (const folders of [[], 'rgthree-comfy', [''], [null]]) {
  test(`throws for the folders ${JSON.stringify(folders)}`, () => {
    assert.throws(() => originalModule(folders, 'rgthree.js'), /folders must list/)
  })
}
