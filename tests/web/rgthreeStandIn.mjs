import { stubModules } from './stubModules.mjs'

export const TYPE = 'Power Lora Loader (rgthree) (Compat)'
export const ROWS = [
  { on: true, lora: 'a.safetensors', strength: 0.5 },
  { on: false, lora: 'b.safetensors', strength: 1.25 },
  { on: true, lora: 'c.safetensors', strength: 1 }
]

const BASE = 'http://comfy.test'
const FOLDER = '/extensions/rgthree-comfy/'
const RGTHREE_FOLDER = {
  'rgthree.js': 'export const rgthree = globalThis.powerLoraTest.rgthree',
  'utils.js': `
    export const addConnectionLayoutSupport = (nodeType) => globalThis.powerLoraTest.calls.push(['layout', nodeType])
    export const addHelpMenuItem = (node, help, options) => options.push({ content: '🛟 Node Help' })`,
  'dialog_info.js': `
    export class RgthreeLoraInfoDialog {
      constructor(file) { globalThis.powerLoraTest.calls.push(['info', file]) }
      show() { return new EventTarget() }
    }`
}

export const rowWidgets = (node) => node.widgets.filter((widget) => widget.name.startsWith('lora_'))
export const savedRows = (node) => rowWidgets(node).map((widget) => widget.serializeValue(node))
export const contents = (items) => items.map((item) => item?.content ?? null)

/** A canvas context that records the text and rounded boxes drawn on it, and the fill colour of each text. */
export function recordingContext() {
  const drawn = []
  const context = {
    drawn,
    fillStyle: '',
    measureText: (text) => ({ width: text.length * 6 }),
    fillText(text, x) {
      drawn.push({ text, x, color: this.fillStyle })
    },
    roundRect(x, y, width, height) {
      drawn.push({ box: [x, y, width, height] })
    }
  }
  return new Proxy(context, { get: (target, key) => (key in target ? target[key] : () => {}) })
}

export function rowsMenu(node) {
  const options = []
  node.getExtraMenuOptions(null, options)
  return options
}

/**
 * Loads the real stand-in with ComfyUI's app and api and rgthree's modules stubbed, and registers it on a
 * stub node class. ComfyUI lists rgthree's folder only if rgthreeFolderLoaded.
 */
export async function loadStandIn({ rgthreeFolderLoaded }) {
  const events = []
  const calls = []
  const extensions = []
  const menus = []
  const loras = ['a.safetensors']
  const loraInfo = {}
  const rgthree = { loadingApiJson: null }
  const rgthreeConfig = { nodes: { power_lora_loader: { show_info_badge: false } } }
  stubModules({
    paths: {
      '/scripts/app.js': 'export const app = globalThis.powerLoraTest.app',
      '/scripts/api.js': 'export const api = globalThis.powerLoraTest.api',
      '/rgthree/common/model_info_service.js':
        'export const LORA_INFO_SERVICE = globalThis.powerLoraTest.loraInfoService',
      '/rgthree/common/rgthree_api.js': 'export const rgthreeApi = globalThis.powerLoraTest.rgthreeApi',
      '/rgthree/common/dialog.js': `
        export class RgthreeHelpDialog extends EventTarget {
          constructor(node) { super(); globalThis.powerLoraTest.calls.push(['help', node.type]) }
          show() { return this }
        }`,
      '/rgthree/config.js': 'export const rgthreeConfig = globalThis.powerLoraTest.rgthreeConfig'
    },
    urls: Object.fromEntries(Object.entries(RGTHREE_FOLDER).map(([file, source]) => [BASE + FOLDER + file, source]))
  })
  const rgthreeFiles = rgthreeFolderLoaded ? Object.keys(RGTHREE_FOLDER).map((file) => FOLDER + file) : []
  globalThis.LiteGraph = {
    NODE_WIDGET_HEIGHT: 20,
    ContextMenu: class {
      constructor(items, options) {
        menus.push({ items, options })
      }
    }
  }
  globalThis.Path2D = class {}
  globalThis.powerLoraTest = {
    calls,
    rgthree,
    rgthreeConfig,
    app: {
      canvas: {
        emitBeforeChange: () => events.push('before'),
        emitAfterChange: () => events.push('after')
      },
      registerExtension: (extension) => extensions.push(extension)
    },
    api: {
      getExtensions: async () => ['/extensions/other-pack/rgthree.js', ...rgthreeFiles],
      fileURL: (path) => BASE + path
    },
    loraInfoService: { getInfo: async (file) => loraInfo[file] ?? null },
    rgthreeApi: { getLoras: async () => loras.map((file) => ({ file })) }
  }

  class ComfyNodeStub {
    constructor() {
      this.type = TYPE
      this.inputs = []
      this.outputs = []
      this.properties = {}
      this.size = [140, 60]
      this.pos = [10, 10]
    }
    addCustomWidget(widget) {
      this.widgets ??= []
      this.widgets.push(widget)
      return widget
    }
    removeWidget(widget) {
      const index = this.widgets?.indexOf(widget) ?? -1
      if (index === -1) throw new Error('Widget not found on this node')
      this.widgets.splice(index, 1)
    }
    computeSize() {
      return [140, 20 * (this.widgets?.length ?? 0)]
    }
    setDirtyCanvas() {
      events.push('dirty')
    }
    configure() {}
    getExtraMenuOptions() {}
    getSlotInPosition() {
      return null
    }
  }

  await import('../../web/rgthree-comfy/power_lora_loader.js')
  const [extension] = extensions
  const register = async () => {
    const nodeType = class extends ComfyNodeStub {}
    await extension.beforeRegisterNodeDef(nodeType, { name: TYPE })
    return nodeType
  }
  const StandIn = await register()

  function newNode() {
    const node = new StandIn()
    node.onNodeCreated()
    return node
  }

  function loadedNode(rows = ROWS) {
    const node = newNode()
    node.configure({ id: 1, widgets_values: [{}, { type: 'PowerLoraLoaderHeaderWidget' }, ...rows, {}, ''] })
    events.length = 0
    return node
  }

  return { events, calls, menus, loras, loraInfo, rgthree, rgthreeConfig, register, newNode, loadedNode }
}
