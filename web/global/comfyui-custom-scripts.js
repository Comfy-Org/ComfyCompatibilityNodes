import { api } from '../../../scripts/api.js'
import { app } from '../../../scripts/app.js'
import { globalExtension, importPackScript } from '../compatExtension.js'

const PACK_EXTENSION = 'pysssss.AutoCompleter'
const SKIP_WIDGETS = new Set(['ttN xyPlot.x_values', 'ttN xyPlot.y_values'])
const NOT_COMPLETED = { completed: false }
const disabledAtLoad = app.extensionManager.setting.get('Comfy.Extension.Disabled')
let packModule
let packImport

function packIsOnWithoutOwnCompletion() {
  const pack = app.extensions.find(({ name }) => name === PACK_EXTENSION)
  return pack !== undefined && !disabledAtLoad.includes(PACK_EXTENSION) && pack.widgetAugmentations === undefined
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
          return (
            app.extensionManager.setting.get('Comfy.VueNodes.Enabled') === true &&
            completion(nodeType, widgetName).completed
          )
        },
        suggest
      }
    ]
  })
)
