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
const ROUTES = ['/rgthree/common/dialog.js', '/rgthree/scripts/x.js']
const PACK_FOLDERS = {
  'rgthree-comfy': ['rgthree-comfy'],
  'comfyui-mxtoolkit': ['comfyui-mxtoolkit', 'comfy mx toolkit'],
  'comfy-unloaded': ['comfy-unloaded']
}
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
  paths: {
    '/scripts/api.js': 'export const api = globalThis.originalModuleTest.api',
    '/web/packFolders.js': `export const PACK_FOLDERS = ${JSON.stringify(PACK_FOLDERS)}`
  },
  urls: {
    ...Object.fromEntries([...LOADED, ...ROUTES].map((entry) => [BASE + entry, imported(entry)])),
    [BASE + '/extensions/rgthree-comfy/broken.js']: "throw new Error('broken on load')",
    [BASE + '/rgthree/broken.js']: "throw new Error('broken on load')"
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
  const module = await originalModule('rgthree-comfy', 'services/config_service.js')
  assert.equal(module.url, BASE + '/extensions/rgthree-comfy/services/config_service.js')
})

test("finds the folder by any of its pack's folder names, quoted or in any case", async () => {
  const originalModule = await freshOriginalModule()
  const module = await originalModule('comfyui-mxtoolkit', 'mx.js')
  assert.equal(module.url, BASE + '/extensions/Comfy%20Mx%20Toolkit/mx.js')
})

test("is null, without a warning, when the original's folder or file isn't loaded", async () => {
  const originalModule = await freshOriginalModule()
  assert.equal(await originalModule('comfy-unloaded', 'mx.js'), null)
  assert.equal(await originalModule('rgthree-comfy', 'dialog_info.js'), null)
  assert.equal(await originalModule('rgthree-comfy', 'config_service.js'), null)
  assert.deepEqual(warnings, [])
})

test('reads the extension list once for all calls', async () => {
  const originalModule = await freshOriginalModule()
  await Promise.all(['rgthree.js', 'utils.js'].map((file) => originalModule('rgthree-comfy', file)))
  await originalModule('rgthree-comfy', 'services/config_service.js')
  assert.deepEqual(listCalls, ['list'])
})

test('is null with a warning when the extension list cannot be read, and reads it again next time', async () => {
  const originalModule = await freshOriginalModule()
  listing = async () => {
    throw new Error('offline')
  }
  assert.equal(await originalModule('rgthree-comfy', 'rgthree.js'), null)
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /rgthree\.js.*offline/)
  listing = async () => LOADED
  const module = await originalModule('rgthree-comfy', 'rgthree.js')
  assert.equal(module.url, BASE + '/extensions/rgthree-comfy/rgthree.js')
  assert.deepEqual(listCalls, ['list', 'list'])
})

test('is null with a warning when the extension list is not a list, and reads it again next time', async () => {
  const originalModule = await freshOriginalModule()
  listing = async () => ({ length: 1 })
  assert.equal(await originalModule('rgthree-comfy', 'rgthree.js'), null)
  assert.match(warnings[0], /not a list/)
  listing = async () => LOADED
  assert.ok(await originalModule('rgthree-comfy', 'rgthree.js'))
  assert.deepEqual(listCalls, ['list', 'list'])
})

test("is null with a warning when the original's module throws as it loads", async () => {
  const originalModule = await freshOriginalModule()
  assert.equal(await originalModule('rgthree-comfy', 'broken.js'), null)
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /broken\.js.*broken on load/)
})

test("finds the original's module past a malformed entry in the extension list", async () => {
  const originalModule = await freshOriginalModule()
  listing = async () => ['/extensions/100%/rgthree.js', ...LOADED]
  const module = await originalModule('rgthree-comfy', 'rgthree.js')
  assert.equal(module.url, BASE + '/extensions/rgthree-comfy/rgthree.js')
  assert.deepEqual(warnings, [])
})

test('gives the module instance the extension loader imported, not a copy', async () => {
  const originalModule = await freshOriginalModule()
  const loaded = await import(BASE + '/extensions/rgthree-comfy/rgthree.js')
  assert.equal(await originalModule('rgthree-comfy', 'rgthree.js'), loaded)
  assert.equal(await originalModule('rgthree-comfy', 'rgthree.js'), loaded)
})

const { originalModule, originalRoute } = await import('../../web/compatExtension.js')

test("imports a route by the URL the original's own imports use, as the same instance", async () => {
  const route = await originalRoute('rgthree-comfy', 'rgthree/common/dialog.js')
  assert.equal(route.url, BASE + '/rgthree/common/dialog.js')
  assert.equal(route, await import(BASE + '/rgthree/common/dialog.js'))
  assert.deepEqual(warnings, [])
})

test('is null with a warning when a route is missing or throws as it loads', async () => {
  assert.equal(await originalRoute('rgthree-comfy', 'rgthree/missing.js'), null)
  assert.equal(await originalRoute('rgthree-comfy', 'rgthree/broken.js'), null)
  assert.equal(warnings.length, 2)
  assert.match(warnings[0], /rgthree\/missing\.js for rgthree-comfy/)
  assert.match(warnings[1], /rgthree\/broken\.js.*broken on load/)
})

const BAD_PATHS = ['', '/rgthree.js', '../rgthree.js', 'a/../rgthree.js', './rgthree.js', 'a//b.js',
  'https://cdn.example/x.js', 'data:text/javascript,1', 'rgthree.js?v=2', 'rgthree.js#x', 'a\\b.js',
  null, ['rgthree.js'], {}, '%2e%2e/x.js', '\t/evil.example/x.js', 'a\n/b.js', 'a\r/b.js']
for (const file of BAD_PATHS) {
  test(`rejects the file or path ${JSON.stringify(file)}`, async () => {
    await assert.rejects(originalModule('rgthree-comfy', file), /not a plain path/)
    await assert.rejects(originalRoute('rgthree-comfy', file), /not a plain path/)
  })
}

test('accepts a route that only contains a ComfyUI prefix further down', async () => {
  const route = await originalRoute('rgthree-comfy', 'rgthree/scripts/x.js')
  assert.equal(route.url, BASE + '/rgthree/scripts/x.js')
})

for (const path of ['extensions/rgthree-comfy/rgthree.js', 'api/rgthree/common/dialog.js', 'internal/logs',
  'scripts/app.js']) {
  test(`rejects the route path ${path}, which ComfyUI serves itself`, async () => {
    await assert.rejects(originalRoute('rgthree-comfy', path), /not a plain path/)
  })
}

for (const pack of ['', 'unknown-pack', 'Rgthree-Comfy', 'constructor', null, ['rgthree-comfy']]) {
  test(`rejects the pack ${JSON.stringify(pack)}`, async () => {
    await assert.rejects(originalModule(pack, 'rgthree.js'), /is not a compat pack id/)
    await assert.rejects(originalRoute(pack, 'rgthree/common/dialog.js'), /is not a compat pack id/)
  })
}
