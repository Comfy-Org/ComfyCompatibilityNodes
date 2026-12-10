import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'

import { stubModules } from './stubModules.mjs'

const BASE = 'http://comfy.test/prefix'
const LOADED = [
  '/extensions/ComfyCompatibilityNodes/compatExtension.js',
  '/extensions/rgthree-comfy/rgthree.js',
  '/extensions/rgthree-comfy/utils.js',
  '/extensions/rgthree-comfy/services/config_service.js',
  '/extensions/rgthree-comfy/broken.js',
  '/extensions/Comfy%20Mx%20Toolkit/mx.js'
]
const imported = (entry) => `export const url = ${JSON.stringify(BASE + entry)}`
const listCalls = []
const warnings = []
let listing

globalThis.originalModuleTest = {
  api: {
    getExtensions: () => {
      listCalls.push('list')
      return listing()
    },
    fileURL: (path) => BASE + path
  }
}
stubModules({
  paths: { '/scripts/api.js': 'export const api = globalThis.originalModuleTest.api' },
  urls: {
    ...Object.fromEntries(LOADED.map((entry) => [BASE + entry, imported(entry)])),
    [BASE + '/extensions/rgthree-comfy/broken.js']: "throw new Error('broken on load')"
  }
})

let instance = 0
/** A fresh compatExtension.js, so each test starts without a remembered extension list. */
async function freshOriginalModule() {
  instance += 1
  return (await import(`../../web/compatExtension.js?instance=${instance}`)).originalModule
}

const { warn } = console
beforeEach(() => {
  listing = async () => LOADED
  listCalls.length = 0
  warnings.length = 0
  console.warn = (...args) => warnings.push(args.join(' '))
})
afterEach(() => {
  console.warn = warn
})

test("imports the original's module by the URL the extension loader used", async () => {
  const originalModule = await freshOriginalModule()
  const module = await originalModule(['rgthree-comfy'], 'services/config_service.js')
  assert.equal(module.url, BASE + '/extensions/rgthree-comfy/services/config_service.js')
})

test('finds the folder by any of its names, quoted or in any case', async () => {
  const originalModule = await freshOriginalModule()
  const module = await originalModule(['comfyui-mxtoolkit', 'comfy mx toolkit'], 'mx.js')
  assert.equal(module.url, BASE + '/extensions/Comfy%20Mx%20Toolkit/mx.js')
})

test("is null, without a warning, when the original's folder or file isn't loaded", async () => {
  const originalModule = await freshOriginalModule()
  assert.equal(await originalModule(['comfyui-mxtoolkit'], 'mx.js'), null)
  assert.equal(await originalModule(['rgthree-comfy'], 'dialog_info.js'), null)
  assert.deepEqual(warnings, [])
})

test('reads the extension list once for every call', async () => {
  const originalModule = await freshOriginalModule()
  await Promise.all(['rgthree.js', 'utils.js'].map((file) => originalModule(['rgthree-comfy'], file)))
  await originalModule(['rgthree-comfy'], 'services/config_service.js')
  assert.deepEqual(listCalls, ['list'])
})

test('is null with a warning when the extension list cannot be read, and reads it again next time', async () => {
  const originalModule = await freshOriginalModule()
  listing = async () => {
    throw new Error('offline')
  }
  assert.equal(await originalModule(['rgthree-comfy'], 'rgthree.js'), null)
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /rgthree\.js.*offline/)
  listing = async () => LOADED
  const module = await originalModule(['rgthree-comfy'], 'rgthree.js')
  assert.equal(module.url, BASE + '/extensions/rgthree-comfy/rgthree.js')
  assert.deepEqual(listCalls, ['list', 'list'])
})

test("is null with a warning when the original's module throws as it loads", async () => {
  const originalModule = await freshOriginalModule()
  assert.equal(await originalModule(['rgthree-comfy'], 'broken.js'), null)
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /broken\.js.*broken on load/)
})

const { originalModule } = await import('../../web/compatExtension.js')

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
