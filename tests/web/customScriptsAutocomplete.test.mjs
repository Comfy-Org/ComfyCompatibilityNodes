import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, beforeEach, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

const web = fileURLToPath(new URL('../../web/', import.meta.url))
const root = mkdtempSync(join(tmpdir(), 'custom-scripts-autocomplete-'))
after(() => rmSync(root, { recursive: true, force: true }))
const PACK_SCRIPTS = [
  '/extensions/ComfyUI-Custom-Scripts/js/autocompleter.js',
  '/extensions/ComfyUI-Custom-Scripts/js/common/autocomplete.js'
]

function served(path) {
  return join(root, ...path.split('/'))
}

function serve(path, text) {
  mkdirSync(join(served(path), '..'), { recursive: true })
  writeFileSync(served(path), text)
}

serve('/package.json', '{ "type": "module" }\n')
serve('/scripts/app.js', 'export const app = new Proxy({}, { get: (_, key) => globalThis.fakeApp[key] })\n')
serve('/scripts/api.js', 'export const api = new Proxy({}, { get: (_, key) => globalThis.fakeApi[key] })\n')
serve(
  PACK_SCRIPTS[1],
  'export class TextAreaAutoComplete {\n' +
    "  static enabled = true\n  static globalSeparator = ', '\n  static suggestionCount = 20\n" +
    '  static replacer = undefined\n  static groups = {}\n  static globalWords = {}\n}\n'
)
mkdirSync(served('/extensions/ccn/global'), { recursive: true })
copyFileSync(join(web, 'compatExtension.js'), served('/extensions/ccn/compatExtension.js'))
copyFileSync(
  join(web, 'global', 'comfyui-custom-scripts.js'),
  served('/extensions/ccn/global/comfyui-custom-scripts.js')
)

const { TextAreaAutoComplete } = await import(pathToFileURL(served(PACK_SCRIPTS[1])).href)

function words(...texts) {
  return Object.fromEntries(texts.map((text) => [text, { text }]))
}

beforeEach(() => {
  Object.assign(TextAreaAutoComplete, {
    enabled: true,
    replacer: undefined,
    suggestionCount: 20,
    groups: {},
    globalWords: {}
  })
})

const CLIP = {
  name: 'CLIPTextEncode',
  input: { required: { text: ['STRING', { multiline: true }], clip: ['CLIP'] } }
}

let loads = 0
async function load({
  packExtension = { name: 'pysssss.AutoCompleter' },
  exportExtension = { name: 'pysssss.WorkflowImage' },
  disabledExtensions = [],
  vueNodes = true,
  defs = [CLIP]
} = {}) {
  const registered = []
  const settings = new Map([
    ['Comfy.VueNodes.Enabled', vueNodes],
    ['Comfy.Extension.Disabled', disabledExtensions]
  ])
  const executed = []
  globalThis.fakeApp = {
    extensions: [packExtension, exportExtension].filter(Boolean),
    extensionManager: {
      setting: { get: (id) => settings.get(id) },
      command: { execute: (command, options) => executed.push([command, options]) }
    },
    registerExtension: (extension) => registered.push(extension)
  }
  globalThis.LiteGraph = { registered_node_types: {} }
  globalThis.fakeApi = {
    getExtensions: async () => [...PACK_SCRIPTS, '/extensions/ccn/global/comfyui-custom-scripts.js'],
    fileURL: (path) => pathToFileURL(served(path)).href
  }
  loads += 1
  await import(`${pathToFileURL(served('/extensions/ccn/global/comfyui-custom-scripts.js')).href}?load=${loads}`)
  const [extension] = registered
  async function register(def) {
    await extension.beforeRegisterNodeDef?.({}, def)
    globalThis.LiteGraph.registered_node_types[def.name] = { nodeData: def }
  }
  for (const def of defs) await register(def)
  const [completion] = extension.widgetAugmentations
  const exporter = registered.find(({ name }) => name.endsWith('.export'))
  return {
    register,
    settings,
    executed,
    menu: (items) => exporter.transformCanvasMenu(items, {}),
    offered: (nodeType, widgetName) => completion.target({ nodeType, widgetName }),
    suggest: (query, widget = { nodeType: 'CLIPTextEncode', widgetName: 'text' }, textAfter = '') =>
      completion.suggest(query, { widget, textAfter })
  }
}

test('completes the multiline prompts the pack completes, on Vue nodes only', async () => {
  const defs = [
    CLIP,
    {
      name: 'ttN xyPlot',
      input: { required: { x_values: ['STRING', { multiline: true }] } }
    },
    {
      name: 'Notes',
      input: {
        required: { note: ['STRING', { multiline: true, 'pysssss.autocomplete': false }] },
        optional: { title: ['STRING', {}], extra: ['STRING', { multiline: true }] }
      }
    },
    { name: 'Markdown', input: { required: { body: ['MARKDOWN', { multiline: true }] } } }
  ]
  const { offered, settings } = await load({ defs })
  assert.equal(offered('CLIPTextEncode', 'text'), true)
  assert.equal(offered('CLIPTextEncode', 'clip'), false)
  assert.equal(offered('ttN xyPlot', 'x_values'), false)
  assert.equal(offered('Notes', 'note'), false)
  assert.equal(offered('Notes', 'title'), false)
  assert.equal(offered('Notes', 'extra'), true)
  assert.equal(offered('Markdown', 'body'), false)
  settings.set('Comfy.VueNodes.Enabled', false)
  assert.equal(offered('CLIPTextEncode', 'text'), false)
})

test('stands down when the pack is missing or brings its own completion', async () => {
  const missing = await load({ packExtension: null })
  assert.equal(missing.offered('CLIPTextEncode', 'text'), false)
  const ownCompletion = await load({ packExtension: { name: 'pysssss.AutoCompleter', widgetAugmentations: [] } })
  assert.equal(ownCompletion.offered('CLIPTextEncode', 'text'), false)
  const disabled = await load({ disabledExtensions: ['pysssss.AutoCompleter'] })
  assert.equal(disabled.offered('CLIPTextEncode', 'text'), false)
})

test('keeps the pack state it started with until the page reloads, as the frontend does', async () => {
  const { offered, settings } = await load()
  settings.set('Comfy.Extension.Disabled', ['pysssss.AutoCompleter'])
  assert.equal(offered('CLIPTextEncode', 'text'), true)
})

test('suggests and inserts the pack’s words as the pack does', async () => {
  TextAreaAutoComplete.globalWords = {
    ...words('embedding:', 'embedding:easynegative', 'my_embed', 'lora:'),
    hi_res: { text: 'hi_res', value: 'highres (detailed)' },
    red_hair: { text: 'red_hair', use_replacer: false }
  }
  TextAreaAutoComplete.replacer = (value) => value.replaceAll('_', ' ')
  const { suggest } = await load()
  assert.deepEqual(suggest('embed'), [
    { label: 'embedding:', insert: 'embedding:, ' },
    { label: 'embedding:easynegative', insert: 'embedding:easynegative, ' },
    { label: 'my_embed', insert: 'my embed, ' }
  ])
  assert.deepEqual(suggest('lora:'), [])
  assert.deepEqual(suggest('hi r'), [{ label: 'hi_res', insert: 'highres \\(detailed\\), ' }])
  assert.deepEqual(suggest('red', undefined, ' , blue'), [{ label: 'red_hair', insert: 'red_hair' }])
  TextAreaAutoComplete.enabled = false
  assert.deepEqual(suggest('embed'), [])
})

test('uses an input’s own words, groups and separator', async () => {
  TextAreaAutoComplete.globalWords = words('global_tag')
  TextAreaAutoComplete.groups = { 'Styles.style': words('style_noir'), artists: words('artist_noir') }
  const config = { words: ['style_noir'], groups: ['artists', '*'], separator: ' | ' }
  const { suggest } = await load({
    defs: [
      {
        name: 'Styles',
        input: { required: { style: ['STRING', { multiline: true, 'pysssss.autocomplete': config }] } }
      },
      { name: 'Bare', input: { required: { text: ['STRING', { multiline: true, 'pysssss.autocomplete': {} }] } } }
    ]
  })
  const style = { nodeType: 'Styles', widgetName: 'style' }
  assert.deepEqual(
    suggest('noir', style).map(({ insert }) => insert),
    ['style_noir | ', 'artist_noir | ']
  )
  assert.deepEqual(suggest('glob', style), [{ label: 'global_tag', insert: 'global_tag | ' }])
  assert.deepEqual(suggest('glob', { nodeType: 'Bare', widgetName: 'text' }), [])
})

test('orders priority, prefix and inner matches as the pack does, up to its suggestion count', async () => {
  TextAreaAutoComplete.globalWords = {
    ...words('skyline', 'Sky Tree', 'blue_sky', 'sky'),
    night_sky: { text: 'night_sky', priority: 1 },
    sky_blue: { text: 'sky_blue', priority: 3 },
    skyward: { text: 'skyward', priority: 3 },
    sky_high: { text: 'sky_high', priority: 5 },
    skyscraper: { text: 'skyscraper', priority: 9 }
  }
  const { suggest } = await load()
  function labels(query) {
    return suggest(query).map(({ label }) => label)
  }
  assert.deepEqual(labels('SKY'), [
    'skyscraper',
    'skyline',
    'Sky Tree',
    'sky_high',
    'skyward',
    'sky_blue',
    'night_sky',
    'blue_sky'
  ])
  TextAreaAutoComplete.suggestionCount = 3
  assert.deepEqual(labels('SKY'), ['skyscraper', 'skyline', 'Sky Tree'])
  TextAreaAutoComplete.globalWords = words('lora:', '<lora:detail:1.0>')
  assert.deepEqual(labels('detail'), ['<lora:detail:1.0>'])
  TextAreaAutoComplete.globalWords = { skyb: { text: 'skyb', priority: 2 }, skya: { text: 'skya', priority: 2 } }
  assert.deepEqual(labels('sky'), ['skya', 'skyb'])
})

test('follows the definition as later extensions leave it, not as it was when this module saw it', async () => {
  const { register, offered } = await load()
  const later = {
    name: 'Later',
    input: { required: { prompt: ['STRING', {}], notes: ['STRING', { multiline: true }] } }
  }
  await register(later)
  later.input.required.prompt[1].multiline = true
  later.input.required.notes[1]['pysssss.autocomplete'] = false
  assert.deepEqual([offered('Later', 'prompt'), offered('Later', 'notes')], [true, false])
})

test('forgets an input a refreshed node definition no longer completes', async () => {
  const { register, offered } = await load()
  await register({
    name: 'CLIPTextEncode',
    input: { required: { text: ['STRING', { multiline: true, 'pysssss.autocomplete': false }] } }
  })
  assert.equal(offered('CLIPTextEncode', 'text'), false)
})

test('lists the pack’s scripts once, however many definitions register', async () => {
  const { register } = await load()
  let listings = 0
  globalThis.fakeApi.getExtensions = async () => {
    listings += 1
    return []
  }
  await register(CLIP)
  assert.equal(listings, 0)
})

test('offers the pack’s words when the pack turns on after start-up', async () => {
  TextAreaAutoComplete.globalWords = words('embedding:')
  const { register, offered, suggest } = await load({ packExtension: null })
  globalThis.fakeApp.extensions.push({ name: 'pysssss.AutoCompleter' })
  await register(CLIP)
  assert.equal(offered('CLIPTextEncode', 'text'), true)
  assert.deepEqual(suggest('embed'), [{ label: 'embedding:', insert: 'embedding:, ' }])
})

function packExportFormats(formats) {
  return formats.flatMap((format) => [
    { content: format, callback: () => `pack ${format}` },
    { content: `${format} (no embedded workflow)`, callback: () => `pack ${format} bare` }
  ])
}

function canvasMenu(exportOptions) {
  return [
    { content: 'Add Group' },
    null,
    {
      content: 'Workflow Image',
      submenu: {
        options: [
          { content: 'Import', callback: () => 'pack import' },
          { content: 'Export', submenu: { options: exportOptions } }
        ]
      }
    }
  ]
}

function exportOptionsOf(items) {
  return items[2].submenu.options[1].submenu.options
}

test('routes the pack’s png exports to core on Vue nodes, as the pack builds them at 609f3af', async () => {
  const { menu, executed } = await load()
  const items = canvasMenu(packExportFormats(['svg', 'png']))

  const shown = menu(items)
  const [svg, svgBare, png, pngBare] = exportOptionsOf(shown)
  png.callback()
  pngBare.callback()

  assert.deepEqual(executed, [
    ['Comfy.ExportWorkflowImage', { metadata: { embedWorkflow: true } }],
    ['Comfy.ExportWorkflowImage', { metadata: { embedWorkflow: false } }]
  ])
  assert.deepEqual([svg, svgBare], exportOptionsOf(items).slice(0, 2))
  assert.equal(shown[2].submenu.options[0], items[2].submenu.options[0])
  assert.equal(exportOptionsOf(items)[2].callback(), 'pack png')
  assert.equal(exportOptionsOf(menu(shown))[2].content, 'png')
})

test('leaves the export menu alone on classic nodes, without the pack, or once the pack hands off', async () => {
  const items = canvasMenu(packExportFormats(['svg', 'png']))
  assert.equal((await load({ vueNodes: false })).menu(items), items)
  assert.equal((await load({ exportExtension: null })).menu(items), items)
  assert.equal((await load({ disabledExtensions: ['pysssss.WorkflowImage'] })).menu(items), items)
  const handedOff = canvasMenu([
    { content: 'png', callback: () => 'core' },
    { content: 'Other formats need the classic node renderer', disabled: true }
  ])
  const warnings = []
  const warn = console.warn
  console.warn = (message) => warnings.push(message)
  try {
    assert.equal((await load()).menu(handedOff), handedOff)
  } finally {
    console.warn = warn
  }
  assert.deepEqual(warnings, [])
})

test('reports a changed export menu once and leaves it as it is', async () => {
  const { menu, executed } = await load()
  const changed = canvasMenu(packExportFormats(['png', 'webp']))
  const warnings = []
  const warn = console.warn
  console.warn = (message) => warnings.push(message)
  try {
    assert.equal(menu(changed), changed)
    assert.equal(menu(changed), changed)
  } finally {
    console.warn = warn
  }
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /pysssss\.WorkflowImage/)
  assert.deepEqual(executed, [])
})
