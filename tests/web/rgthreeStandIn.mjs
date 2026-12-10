import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

import { stubModules } from './stubModules.mjs'

export const TYPE = 'Power Lora Loader (rgthree) (Compat)'
export const ROWS = [
  { on: true, lora: 'a.safetensors', strength: 0.5 },
  { on: false, lora: 'b.safetensors', strength: 1.25 },
  { on: true, lora: 'c.safetensors', strength: 1 }
]

/**
 * A checkout of rgthree-comfy at its Upstream.base_commit. With it, the stand-in runs on rgthree's own
 * utils_canvas.js, utils_widgets.js, utils_menu.js and shared_utils.js; without it, on the stubs below.
 */
export const RGTHREE_PACK_PATH = process.env.RGTHREE_PACK_PATH
const BASE_COMMIT = /base_commit="([0-9a-f]{40})"/.exec(
  readFileSync(new URL('../../compat/rgthree-comfy/__init__.py', import.meta.url), 'utf8')
)[1]

const BASE = 'http://comfy.test'
const FOLDER = '/extensions/rgthree-comfy/'
const ROUTES = {
  'rgthree/common/model_info_service.js': 'export const LORA_INFO_SERVICE = globalThis.powerLoraTest.loraInfoService',
  'rgthree/common/rgthree_api.js': 'export const rgthreeApi = globalThis.powerLoraTest.rgthreeApi',
  'rgthree/common/dialog.js': `
    export class RgthreeHelpDialog extends EventTarget {
      constructor(node) { super(); globalThis.powerLoraTest.calls.push(['help', node.type]) }
      show() { return this }
    }`,
  'rgthree/config.js': 'export const rgthreeConfig = globalThis.powerLoraTest.rgthreeConfig',
  'rgthree/common/shared_utils.js': `
    export function moveArrayItem(arr, itemOrFrom, to) {
      const from = typeof itemOrFrom === 'number' ? itemOrFrom : arr.indexOf(itemOrFrom)
      arr.splice(to, 0, arr.splice(from, 1)[0])
    }`
}
const RGTHREE_FOLDER = {
  'rgthree.js': 'export const rgthree = globalThis.powerLoraTest.rgthree',
  'utils.js': `
    export const addConnectionLayoutSupport = (nodeType) => globalThis.powerLoraTest.calls.push(['layout', nodeType])
    export const addHelpMenuItem = (node, help, options) => options.push({ content: '🛟 Node Help' })`,
  'dialog_info.js': `
    export class RgthreeLoraInfoDialog {
      constructor(file) { globalThis.powerLoraTest.calls.push(['info', file]) }
      show() { return new EventTarget() }
    }`,
  'base_node.js': `
    export class RgthreeBaseNode {
      defaultGetSlotMenuOptions(slot) {
        const items = []
        if (slot?.output?.links?.length) items.push({ content: 'Disconnect Links', slot })
        const inputOrOutput = slot.input || slot.output
        if (inputOrOutput) {
          if (inputOrOutput.removable)
            items.push(inputOrOutput.locked ? { content: 'Cannot remove' } : { content: 'Remove Slot', slot })
          if (!inputOrOutput.nameLocked) items.push({ content: 'Rename Slot', slot })
        }
        return items
      }
    }`,
  'utils_canvas.js': `
    export const isLowQuality = () => false
    export const fitString = (ctx, str) => str
    export function drawRoundedRectangle(ctx, { pos, size }) { ctx.roundRect(...pos, ...size) }
    export function drawTogglePart(ctx, { posX, height }) { return [posX, height * 1.5] }
    export function drawInfoIcon(ctx, x, y, size) { ctx.roundRect(x, y, size, size) }
    export function drawNumberWidgetPart(ctx, { posX, value, textColor }) {
      const left = posX - drawNumberWidgetPart.WIDTH_TOTAL
      const fillStyle = ctx.fillStyle
      if (textColor) ctx.fillStyle = textColor
      ctx.fillText(value.toFixed(2), left + 28)
      ctx.fillStyle = fillStyle
      return [[left, 9], [left + 12, 32], [left + 47, 9]]
    }
    drawNumberWidgetPart.WIDTH_TOTAL = 56`,
  'utils_widgets.js': `
    export class RgthreeBaseWidget {
      constructor(name) {
        Object.assign(this, { name, type: 'custom', options: {}, y: 0, last_y: 0, mouseDowned: null, hitAreas: {} })
      }
      serializeValue() { return this.value }
      within(pos, [x, width]) { return pos[0] >= x && pos[0] <= x + width }
      mouse(event, pos, node) {
        const parts = Object.values(this.hitAreas).filter((part) => this.within(pos, part.bounds))
        if (event.type === 'pointerdown') {
          this.mouseDowned = [...pos]
          this.downed = parts.filter((part) => part.onClick)
          for (const part of parts) part.onDown?.apply(this, [event, pos, node, part])
        } else if (event.type === 'pointerup' && this.mouseDowned) {
          for (const part of this.downed) if (parts.includes(part)) part.onClick.apply(this, [event, pos, node, part])
          this.cancelMouseDown()
          this.onMouseUp(event, pos, node)
        }
        return true
      }
      cancelMouseDown() { this.mouseDowned = null }
      onMouseUp() {}
    }
    export class RgthreeBetterButtonWidget extends RgthreeBaseWidget {
      constructor(name, mouseClickCallback) { super(name); this.value = ''; this.mouseClickCallback = mouseClickCallback }
    }
    export class RgthreeDividerWidget extends RgthreeBaseWidget {
      constructor(widgetOptions) {
        super('divider')
        Object.assign(this, { value: {}, options: { serialize: false }, widgetOptions })
      }
    }`,
  'utils_menu.js': `
    export function showLoraChooser(event, callback, parentMenu, loras) {
      new LiteGraph.ContextMenu(loras, { event, title: 'Choose a lora', callback })
    }`
}
const REAL_FILES = {
  [FOLDER + 'utils_canvas.js']: 'web/comfyui/utils_canvas.js',
  [FOLDER + 'utils_widgets.js']: 'web/comfyui/utils_widgets.js',
  [FOLDER + 'utils_menu.js']: 'web/comfyui/utils_menu.js',
  '/rgthree/common/shared_utils.js': 'web/common/shared_utils.js'
}

function rgthreeSource(path, stub) {
  if (!RGTHREE_PACK_PATH || !REAL_FILES[path]) return stub
  return pathToFileURL(`${RGTHREE_PACK_PATH}/${REAL_FILES[path]}`).href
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
 * Loads the real stand-in with ComfyUI's app and api and rgthree's modules served as stubs (with
 * RGTHREE_PACK_PATH, partly as rgthree's own files), and registers it on a stub node class.
 * ComfyUI lists all of rgthree's folder if rgthreeFolderLoaded is true, or only the files it lists.
 */
export async function loadStandIn({ rgthreeFolderLoaded }) {
  if (RGTHREE_PACK_PATH) {
    const head = execFileSync('git', ['-C', RGTHREE_PACK_PATH, 'rev-parse', 'HEAD'], { encoding: 'utf8' })
    if (!head.startsWith(BASE_COMMIT)) throw new Error(`RGTHREE_PACK_PATH is at ${head.trim()}, not ${BASE_COMMIT}`)
  }
  const events = []
  const calls = []
  const extensions = []
  const menus = []
  const errors = []
  const loras = ['a.safetensors']
  const loraInfo = {}
  const rgthree = { loadingApiJson: null }
  const rgthreeConfig = { nodes: { power_lora_loader: { show_info_badge: false } } }
  stubModules({
    paths: {
      '/scripts/app.js': 'export const app = globalThis.powerLoraTest.app',
      '/scripts/api.js': 'export const api = globalThis.powerLoraTest.api',
      '/rgthree/common/rgthree_api.js': ROUTES['rgthree/common/rgthree_api.js']
    },
    urls: Object.fromEntries([
      ...Object.entries(ROUTES).map(([path, source]) => [BASE + '/' + path, rgthreeSource('/' + path, source)]),
      ...Object.entries(RGTHREE_FOLDER).map(([file, source]) => [BASE + FOLDER + file, rgthreeSource(FOLDER + file, source)])
    ]),
    esmUnder: RGTHREE_PACK_PATH ? [pathToFileURL(`${RGTHREE_PACK_PATH}/web/`).href] : []
  })
  const folderFiles = rgthreeFolderLoaded === true ? Object.keys(RGTHREE_FOLDER) : rgthreeFolderLoaded || []
  const rgthreeFiles = folderFiles.map((file) => FOLDER + file)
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
        editor_alpha: 1,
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

  const standIn = await import('../../web/rgthree-comfy/power_lora_loader.js')
  const [extension] = extensions
  const register = async () => {
    const nodeType = class extends ComfyNodeStub {}
    const { error } = console
    console.error = (...args) => errors.push(args.join(' '))
    try {
      await extension.beforeRegisterNodeDef(nodeType, { name: TYPE })
    } finally {
      console.error = error
    }
    return nodeType
  }
  const StandIn = await register()

  function newNode() {
    const node = new StandIn()
    node.onNodeCreated?.()
    return node
  }

  function loadedNode(rows = ROWS) {
    const node = newNode()
    node.configure({ id: 1, widgets_values: [{}, { type: 'PowerLoraLoaderHeaderWidget' }, ...rows, {}, ''] })
    events.length = 0
    return node
  }

  return {
    events, calls, menus, errors, loras, loraInfo, rgthree, rgthreeConfig, standIn, register, newNode, loadedNode
  }
}
