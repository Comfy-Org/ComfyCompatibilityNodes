import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

const web = fileURLToPath(new URL('../../web/', import.meta.url))

/**
 * Serves web/global/<file> and compatExtension.js as ComfyUI would, next to fake scripts/app.js and scripts/api.js,
 * and loads a fresh copy of the module on each `load`. The served folder is removed after the test file's tests.
 */
export function globalModuleHost(file) {
  const root = mkdtempSync(join(tmpdir(), 'global-module-'))
  after(() => rmSync(root, { recursive: true, force: true }))
  const modulePath = `/extensions/ccn/global/${file}`
  function served(path) {
    return join(root, ...path.split('/'))
  }
  function url(path) {
    return pathToFileURL(served(path)).href
  }
  function serve(path, text) {
    mkdirSync(join(served(path), '..'), { recursive: true })
    writeFileSync(served(path), text)
  }
  serve('/package.json', '{ "type": "module" }\n')
  serve('/scripts/app.js', 'export const app = new Proxy({}, { get: (_, key) => globalThis.fakeApp[key] })\n')
  serve('/scripts/api.js', 'export const api = new Proxy({}, { get: (_, key) => globalThis.fakeApi[key] })\n')
  mkdirSync(served('/extensions/ccn/global'), { recursive: true })
  copyFileSync(join(web, 'compatExtension.js'), served('/extensions/ccn/compatExtension.js'))
  copyFileSync(join(web, 'global', file), served(modulePath))

  let loads = 0
  async function load({ extensions, settings, scripts, defs, workflow, canvas }) {
    const registered = []
    globalThis.fakeApp = {
      extensions,
      canvas,
      extensionManager: { setting: { get: (id) => settings.get(id) }, workflow },
      registerExtension: (extension) => registered.push(extension)
    }
    globalThis.fakeApi = { getExtensions: async () => [...scripts, modulePath], fileURL: url }
    loads += 1
    await import(`${url(modulePath)}?load=${loads}`)
    globalThis.LiteGraph = { registered_node_types: {} }
    const [extension] = registered
    async function register(def) {
      await extension.beforeRegisterNodeDef?.({}, def)
      globalThis.LiteGraph.registered_node_types[def.name] = { nodeData: def }
    }
    for (const def of defs) await register(def)
    return { extension, register }
  }
  return { serve, url, load }
}
