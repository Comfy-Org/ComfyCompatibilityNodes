import { api } from '../../../scripts/api.js'
import { app } from '../../../scripts/app.js'
import { globalExtension, importPackScript } from '../compatExtension.js'

const PACK_EXTENSION = 'pysssss.AutoCompleter'
const EXPORT_EXTENSION = 'pysssss.WorkflowImage'
const PACK_EXPORT_LABELS = ['svg', 'svg (no embedded workflow)', 'png', 'png (no embedded workflow)']
const HANDED_OFF_EXPORT_LABELS = ['png', 'Other formats need the classic node renderer']
const EMBEDS_WORKFLOW = new Map([
  ['png', true],
  ['png (no embedded workflow)', false]
])
const SKIP_WIDGETS = new Set(['ttN xyPlot.x_values', 'ttN xyPlot.y_values'])
const NOT_COMPLETED = { completed: false }
const disabledAtLoad = app.extensionManager.setting.get('Comfy.Extension.Disabled')
let packModule
let packImport
let exportReported = false

function enabledPackExtension(name) {
  return disabledAtLoad.includes(name) ? undefined : app.extensions.find((extension) => extension.name === name)
}

function packIsOnWithoutOwnCompletion() {
  const pack = enabledPackExtension(PACK_EXTENSION)
  return pack !== undefined && pack.widgetAugmentations === undefined
}

function vueNodesOn() {
  return app.extensionManager.setting.get('Comfy.VueNodes.Enabled') === true
}

function importPackWords() {
  packImport ??= importPackScript(api, 'js/autocompleter.js', 'js/common/autocomplete.js').then(
    (module) => {
      packModule = module
      if (!module) console.warn(`${PACK_EXTENSION} word lists were not found in exactly one served folder`)
    },
    (error) => console.warn(`${PACK_EXTENSION} word lists could not be imported`, error)
  )
  return packImport
}

function completion(nodeType, widgetName) {
  const input = LiteGraph.registered_node_types[nodeType]?.nodeData?.input
  const [type, options] = { ...input?.required, ...input?.optional }[widgetName] ?? []
  const config = options?.['pysssss.autocomplete']
  const id = `${nodeType}.${widgetName}`
  return type === 'STRING' && options?.multiline && config !== false && !SKIP_WIDGETS.has(id)
    ? { completed: true, id, config }
    : NOT_COMPLETED
}

function isConfigObject(config) {
  return typeof config === 'object' && config !== null
}

function wordsFor({ groups, globalWords }, id, config) {
  if (!isConfigObject(config)) return globalWords
  const words = {}
  if (config.words) Object.assign(words, groups[id] ?? {})
  for (const group of config.groups ?? []) Object.assign(words, group === '*' ? globalWords : (groups[group] ?? {}))
  return words
}

function filteredWords(words, term, count) {
  const lowerTerm = term.toLocaleLowerCase()
  const priorityMatches = []
  const prefixMatches = []
  const includesMatches = []
  for (const word of Object.keys(words)) {
    const lowerWord = word.toLocaleLowerCase()
    const pos = lowerWord.indexOf(lowerTerm)
    if (lowerWord === lowerTerm || pos === -1) continue
    const wordInfo = words[word]
    if (wordInfo.priority) priorityMatches.push(wordInfo)
    else if (pos) includesMatches.push(wordInfo)
    else prefixMatches.push(wordInfo)
  }
  priorityMatches.sort(
    (a, b) => b.priority - a.priority || a.text.length - b.text.length || a.text.localeCompare(b.text)
  )
  const top = priorityMatches.length * 0.2
  return [
    ...priorityMatches.slice(0, top),
    ...prefixMatches,
    ...priorityMatches.slice(top),
    ...includesMatches
  ].slice(0, count)
}

function insertedText(TextAreaAutoComplete, wordInfo) {
  const value = wordInfo.value ?? wordInfo.text
  const replaced =
    TextAreaAutoComplete.replacer && (wordInfo.use_replacer ?? true) ? TextAreaAutoComplete.replacer(value) : value
  return replaced.replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

function suggest(query, { widget, textAfter }) {
  const TextAreaAutoComplete = packModule?.TextAreaAutoComplete
  if (!TextAreaAutoComplete?.enabled) return []
  const { completed, id, config } = completion(widget.nodeType, widget.widgetName)
  if (!completed) return []
  const separator = (isConfigObject(config) ? config.separator : undefined) ?? TextAreaAutoComplete.globalSeparator
  const suffix = textAfter.trim().startsWith(separator.trim()) ? '' : separator
  return filteredWords(
    wordsFor(TextAreaAutoComplete, id, config),
    query.replace(/\s/g, '_'),
    TextAreaAutoComplete.suggestionCount
  ).map((wordInfo) => ({ label: wordInfo.text, insert: insertedText(TextAreaAutoComplete, wordInfo) + suffix }))
}

function sameLabels(items, labels) {
  return items?.length === labels.length && items.every((item, index) => item?.content === labels[index])
}

function withSubmenuOptions(item, options) {
  return { ...item, submenu: { ...item.submenu, options } }
}

function exportWithCore(embedWorkflow) {
  app.extensionManager.command.execute('Comfy.ExportWorkflowImage', { metadata: { embedWorkflow } })
}

function reportUnknownExportMenu() {
  if (exportReported) return
  exportReported = true
  console.warn(`${EXPORT_EXTENSION}: its Workflow Image export menu is new to this module, so it is left as it is`)
}

function exportMenuRoutedToCore(items) {
  if (!vueNodesOn()) return items
  const image = items.find((item) => item?.content === 'Workflow Image')
  if (!image) return items
  const exportItem = image.submenu?.options?.find((item) => item?.content === 'Export')
  const formats = exportItem?.submenu?.options
  if (sameLabels(formats, HANDED_OFF_EXPORT_LABELS)) return items
  if (!sameLabels(formats, PACK_EXPORT_LABELS)) {
    reportUnknownExportMenu()
    return items
  }
  const routedFormats = formats.map((item) =>
    EMBEDS_WORKFLOW.has(item.content)
      ? { ...item, callback: () => exportWithCore(EMBEDS_WORKFLOW.get(item.content)) }
      : item
  )
  const routedImage = withSubmenuOptions(
    image,
    image.submenu.options.map((item) => (item === exportItem ? withSubmenuOptions(exportItem, routedFormats) : item))
  )
  return items.map((item) => (item === image ? routedImage : item))
}

app.registerExtension(
  globalExtension({
    pack: 'comfyui-custom-scripts',
    name: 'autocomplete',
    detect: packIsOnWithoutOwnCompletion,
    beforeRegisterNodeDef() {
      return importPackWords()
    },
    widgetAugmentations: [
      {
        id: 'words',
        kind: 'text-completion',
        delimiters: ',;"|{}()\n',
        minQueryLength: 1,
        target({ nodeType, widgetName }) {
          return vueNodesOn() && completion(nodeType, widgetName).completed
        },
        suggest
      }
    ]
  })
)

app.registerExtension(
  globalExtension({
    pack: 'comfyui-custom-scripts',
    name: 'export',
    detect: () => enabledPackExtension(EXPORT_EXTENSION) !== undefined,
    transformCanvasMenu: exportMenuRoutedToCore
  })
)
