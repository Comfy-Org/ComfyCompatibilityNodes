import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'

import {
  RGTHREE_PACK_PATH,
  ROWS,
  TYPE,
  contents,
  loadStandIn,
  recordingContext,
  rowWidgets,
  rowsMenu,
  savedRows
} from './rgthreeStandIn.mjs'

const { events, calls, menus, errors, loras, loraInfo, rgthree, rgthreeConfig, standIn, register, newNode, loadedNode } =
  await loadStandIn({ rgthreeFolderLoaded: true })

const ROW_HEIGHT = 20

function drawRow(node, row) {
  const context = recordingContext()
  row.draw(context, node, node.size[0], 0, ROW_HEIGHT)
  return context.drawn
}

function click(node, row, x) {
  row.mouse({ type: 'pointerdown' }, [x, ROW_HEIGHT / 2], node)
  row.mouse({ type: 'pointerup' }, [x, ROW_HEIGHT / 2], node)
}

beforeEach(() => {
  events.length = 0
  calls.length = 0
  menus.length = 0
})

test('a new node, created without widgets, gets its header and Add Lora button', () => {
  assert.deepEqual(
    newNode().widgets.map((widget) => widget.name),
    ['divider', 'PowerLoraLoaderHeaderWidget', 'divider', '➕ Add Lora']
  )
})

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

test("code that calls the original node's methods gets the same results from the stand-in", () => {
  const node = loadedNode()
  assert.equal(newNode().hasLoraWidgets(), false)
  assert.equal(node.hasLoraWidgets(), true)
  assert.equal(node.allLorasState(), null)
  node.toggleAllLoras()
  assert.equal(node.allLorasState(), true)

  const row = node.addNewLoraWidget('d.safetensors')
  assert.equal(row.name, 'lora_4')
  assert.equal(row.value.lora, 'd.safetensors')
  assert.deepEqual(
    node.widgets.map((widget) => widget.name),
    ['divider', 'PowerLoraLoaderHeaderWidget', 'lora_1', 'lora_2', 'lora_3', 'lora_4', 'divider', '➕ Add Lora']
  )
  assert.match(node.getHelp(), /LoRA rows/)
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
  const nodeType = await register()
  assert.deepEqual(calls, [['layout', nodeType]])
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

test('right-clicking a row on the canvas finds that row', () => {
  const node = loadedNode()
  node.widgets.forEach((widget, index) => (widget.last_y = ROW_HEIGHT * (index + 1)))
  const rowTop = (row) => node.pos[1] + row.last_y
  const [, second] = rowWidgets(node)
  assert.equal(node.getSlotInPosition(0, rowTop(second) + 5).widget, second)
  assert.equal(node.getSlotInPosition(0, rowTop(node.widgets[1]) + 5), null)
})

test("rgthree's info badge setting adds a badge to each row that opens Show Info", () => {
  const node = loadedNode()
  const [row] = rowWidgets(node)
  const isBadge = (drawn) => drawn.box && drawn.box[2] === drawn.box[3]
  assert.equal(drawRow(node, row).some(isBadge), false)
  rgthreeConfig.nodes.power_lora_loader.show_info_badge = true
  try {
    const badge = drawRow(node, row).find(isBadge)
    click(node, row, badge.box[0] + 1)
  } finally {
    rgthreeConfig.nodes.power_lora_loader.show_info_badge = false
  }
  assert.deepEqual(calls, [['info', 'a.safetensors']])
})

test("a strength outside the range rgthree has for that lora is drawn in rgthree's warning colour", async () => {
  loraInfo['b.safetensors'] = { strengthMin: 0, strengthMax: 1 }
  try {
    const node = loadedNode()
    const [inRange, outOfRange] = rowWidgets(node)
    await Promise.all([inRange.loraInfoPromise, outOfRange.loraInfoPromise])
    const strengthColour = (row) => drawRow(node, row).find((drawn) => /^\d+\.\d\d$/.test(drawn.text)).color
    assert.equal(strengthColour(outOfRange), '#c66')
    assert.notEqual(strengthColour(inRange), '#c66')
  } finally {
    delete loraInfo['b.safetensors']
  }
})

test("clicking a row's lora offers rgthree's loras in rgthree's order, and sets the one chosen", async () => {
  loras.splice(0, loras.length, 'z.safetensors', 'a.safetensors', 'm.safetensors')
  try {
    const node = loadedNode()
    node.size[0] = 400
    const [row] = rowWidgets(node)
    const name = drawRow(node, row).find((drawn) => drawn.text === 'a.safetensors')
    click(node, row, name.x + 1)
    await new Promise((resolve) => setImmediate(resolve))
    assert.deepEqual(menus[0].items, ['z.safetensors', 'a.safetensors', 'm.safetensors'])
    menus[0].options.callback('m.safetensors')
    assert.equal(row.value.lora, 'm.safetensors')
  } finally {
    loras.splice(0, loras.length, 'a.safetensors')
  }
})

test("pressing ? opens rgthree's help dialog for the node, once until it closes", () => {
  const node = loadedNode()
  node.onKeyDown({ key: '?' })
  node.onKeyDown({ key: '?' })
  assert.deepEqual(calls, [['help', TYPE]])
  node.helpDialog.dispatchEvent(new Event('close'))
  node.onKeyDown({ key: '?' })
  assert.equal(calls.length, 2)
})

test('with all of rgthree loaded, the stand-in reports nothing missing', () => {
  assert.deepEqual(errors, [])
})

test('a name rgthree no longer exports, or a module that failed to load, is named', async () => {
  const modules = await standIn.loadRgthree()
  assert.deepEqual(standIn.missingFromRgthree(modules), [])
  const renamed = { ...modules, utils: { addConnectionLayoutSupport: modules.utils.addConnectionLayoutSupport } }
  assert.deepEqual(standIn.missingFromRgthree(renamed), ['utils.js addHelpMenuItem'])
  assert.deepEqual(standIn.missingFromRgthree({ ...modules, modelInfo: null }), [
    'rgthree/common/model_info_service.js LORA_INFO_SERVICE.getInfo'
  ])
})

test('every export of the stubbed rgthree modules, all of which the stand-in uses, is checked', { skip: !!RGTHREE_PACK_PATH }, async () => {
  const modules = await standIn.loadRgthree()
  for (const [key, module] of Object.entries(modules)) {
    assert.notDeepEqual(standIn.missingFromRgthree({ ...modules, [key]: null }), [], key)
    for (const name of Object.keys(module)) {
      const { [name]: dropped, ...rest } = module
      assert.notDeepEqual(standIn.missingFromRgthree({ ...modules, [key]: rest }), [], `${key}.${name}`)
    }
  }
})

test('a RgthreeBaseWidget method the stand-in calls, if rgthree drops it, is named', async () => {
  const modules = await standIn.loadRgthree()
  for (const method of ['cancelMouseDown', 'onMouseUp']) {
    class Dropped extends modules.widgets.RgthreeBaseWidget {}
    Dropped.prototype[method] = undefined
    const widgets = { ...modules.widgets, RgthreeBaseWidget: Dropped }
    assert.deepEqual(standIn.missingFromRgthree({ ...modules, widgets }), [
      `utils_widgets.js RgthreeBaseWidget.prototype.${method}`
    ])
  }
})

test("a slot that isn't a lora row gets rgthree's own slot menu", () => {
  const node = loadedNode()
  assert.deepEqual(contents(node.getSlotMenuOptions({ output: { links: [1] } })), ['Disconnect Links', 'Rename Slot'])
})

test("with RGTHREE_PACK_PATH, the stand-in draws with rgthree's own utils_canvas.js", { skip: !RGTHREE_PACK_PATH }, async () => {
  const { canvas } = await standIn.loadRgthree()
  assert.equal(typeof canvas.measureText, 'function')
})
