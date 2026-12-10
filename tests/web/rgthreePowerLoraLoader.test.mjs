import assert from 'node:assert/strict'
import { before, beforeEach, test } from 'node:test'

import { stubModules } from './stubModules.mjs'

const TYPE = 'Power Lora Loader (rgthree) (Compat)'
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

stubModules({
  paths: {
    '/scripts/app.js': 'export const app = globalThis.powerLoraTest.app',
    '/scripts/api.js': 'export const api = globalThis.powerLoraTest.api',
    '/rgthree/common/model_info_service.js':
      'export const LORA_INFO_SERVICE = globalThis.powerLoraTest.loraInfoService',
    '/rgthree/common/rgthree_api.js': 'export const rgthreeApi = globalThis.powerLoraTest.rgthreeApi',
    '/rgthree/common/dialog.js': 'export class RgthreeHelpDialog {}',
    '/rgthree/config.js': 'export const rgthreeConfig = {}'
  },
  urls: Object.fromEntries(Object.entries(RGTHREE_FOLDER).map(([file, source]) => [BASE + FOLDER + file, source]))
})

const events = []
const calls = []
const extensions = []
const loadedExtensions = ['/extensions/other-pack/rgthree.js', ...Object.keys(RGTHREE_FOLDER).map((file) => FOLDER + file)]
const rgthree = { loadingApiJson: null }

globalThis.LiteGraph = { NODE_WIDGET_HEIGHT: 20 }
globalThis.powerLoraTest = {
  calls,
  rgthree,
  app: {
    canvas: {
      emitBeforeChange: () => events.push('before'),
      emitAfterChange: () => events.push('after')
    },
    registerExtension: (extension) => extensions.push(extension)
  },
  api: {
    getExtensions: async () => loadedExtensions,
    fileURL: (path) => BASE + path
  },
  loraInfoService: { getInfo: async () => null },
  rgthreeApi: { getLoras: async () => [{ file: 'a.safetensors' }] }
}

class ComfyNodeStub {
  constructor() {
    this.type = TYPE
    this.widgets = []
    this.properties = {}
    this.size = [200, 100]
    this.pos = [0, 0]
  }
  addCustomWidget(widget) {
    this.widgets.push(widget)
    return widget
  }
  removeWidget(widget) {
    this.widgets.splice(this.widgets.indexOf(widget), 1)
  }
  computeSize() {
    return [200, 20 * this.widgets.length]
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

class StandIn extends ComfyNodeStub {}

before(async () => {
  await import('../../web/rgthree-comfy/power_lora_loader.js')
  const [extension] = extensions
  await extension.beforeRegisterNodeDef(StandIn, { name: TYPE })
})

beforeEach(() => {
  events.length = 0
  calls.length = 0
})

const ROWS = [
  { on: true, lora: 'a.safetensors', strength: 0.5 },
  { on: false, lora: 'b.safetensors', strength: 1.25 },
  { on: true, lora: 'c.safetensors', strength: 1 }
]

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

const rowWidgets = (node) => node.widgets.filter((widget) => widget.name.startsWith('lora_'))
const savedRows = (node) => rowWidgets(node).map((widget) => widget.serializeValue(node))
const contents = (items) => items.map((item) => item?.content ?? null)

function rowsMenu(node) {
  const options = []
  node.getExtraMenuOptions(null, options)
  return options
}

test('a saved node loads back with every row, and saves the same values again', () => {
  const node = loadedNode()
  assert.deepEqual(
    rowWidgets(node).map((widget) => widget.name),
    ['lora_1', 'lora_2', 'lora_3']
  )
  assert.deepEqual(savedRows(node), ROWS)
  assert.deepEqual(savedRows(loadedNode(savedRows(node))), ROWS)
})

test('the node menu lists each row, with the same items as its right-click menu', () => {
  const node = loadedNode()
  const [entry, separator] = rowsMenu(node)
  assert.equal(entry.content, 'LoRA rows')
  assert.equal(separator, null)
  assert.deepEqual(contents(entry.submenu.options), [
    '1. a.safetensors (on)',
    '2. b.safetensors (off)',
    '3. c.safetensors (on)'
  ])
  assert.deepEqual(
    contents(node.getSlotMenuOptions({ widget: rowWidgets(node)[1] })),
    contents(entry.submenu.options[1].submenu.options)
  )
})

test('a right-click row change is one canvas change', () => {
  const node = loadedNode()
  const items = node.getSlotMenuOptions({ widget: rowWidgets(node)[1] })
  items.find((item) => item?.content.includes('Move Up')).callback()
  assert.deepEqual(events, ['before', 'dirty', 'after'])
  assert.deepEqual(
    rowWidgets(node).map((widget) => widget.value.lora),
    ['b.safetensors', 'a.safetensors', 'c.safetensors']
  )
})

test('a node menu row change is one canvas change', () => {
  const node = loadedNode()
  const [entry] = rowsMenu(node)
  entry.submenu.options[2].submenu.options.find((item) => item?.content.includes('Remove')).callback()
  assert.deepEqual(events, ['before', 'dirty', 'after'])
  assert.deepEqual(savedRows(node), ROWS.slice(0, 2))
})

test('a node without rows has no LoRA rows entry, but keeps rgthree help', () => {
  assert.deepEqual(contents(rowsMenu(newNode())), ['🛟 Node Help'])
})

test("Show Info opens rgthree's lora info dialog for that row", () => {
  const node = loadedNode()
  node.getSlotMenuOptions({ widget: rowWidgets(node)[2] })[0].callback()
  assert.deepEqual(calls, [['info', 'c.safetensors']])
})

test("rgthree's connections layout menu is added to the stand-in", async () => {
  class Fresh extends ComfyNodeStub {}
  await extensions[0].beforeRegisterNodeDef(Fresh, { name: TYPE })
  assert.deepEqual(calls, [['layout', Fresh]])
})

test('loading API JSON gives the stand-in the rows in its prompt', () => {
  rgthree.loadingApiJson = {
    7: { class_type: TYPE, inputs: { clip: ['3', 1], lora_1: ROWS[0], lora_2: ROWS[1], '➕ Add Lora': '' } }
  }
  try {
    const node = newNode()
    node.id = 7
    node.onAdded()
    assert.deepEqual(savedRows(node), ROWS.slice(0, 2))
  } finally {
    rgthree.loadingApiJson = null
  }
})

test('a node added outside an API JSON load keeps its rows', () => {
  const node = loadedNode()
  node.onAdded()
  assert.deepEqual(savedRows(node), ROWS)
})

test("without rgthree's folder loaded, the stand-in keeps its rows and menu and leaves out rgthree's extras", async () => {
  loadedExtensions.length = 0
  await import('../../web/rgthree-comfy/power_lora_loader.js?without-rgthree-folder')
  class Bare extends ComfyNodeStub {}
  await extensions.at(-1).beforeRegisterNodeDef(Bare, { name: TYPE })
  const node = new Bare()
  node.onNodeCreated()
  node.configure({ id: 1, widgets_values: ROWS })
  assert.deepEqual(savedRows(node), ROWS)
  const options = []
  node.getExtraMenuOptions(null, options)
  assert.deepEqual(contents(options).slice(0, 2), ['LoRA rows', null])
  assert.equal(options.length, 2)
  node.getSlotMenuOptions({ widget: rowWidgets(node)[0] })[0].callback()
  rgthree.loadingApiJson = { 1: { class_type: TYPE, inputs: { lora_1: ROWS[0] } } }
  try {
    node.onAdded()
  } finally {
    rgthree.loadingApiJson = null
  }
  assert.deepEqual(savedRows(node), ROWS)
  assert.deepEqual(calls, [])
})
