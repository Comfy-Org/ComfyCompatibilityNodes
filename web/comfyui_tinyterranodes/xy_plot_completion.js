/* Derived from TinyTerra/ComfyUI_tinyterraNodes js/ttNxyPlotAdv.js, GPL-3.0 (see LICENSE). Modified by Comfy Compatibility to answer the frontend's text completion. */

export const PLOT_WIDGETS = ['x_plot', 'y_plot', 'z_plot']

const XY_PLOT_TYPES = ['ttN advanced xyPlot', 'ttN advanced xyPlot (Compat)']
const WIDGETS_TO_IGNORE = [
  'control_after_generate',
  'empty_latent_aspect',
  'empty_latent_width',
  'empty_latent_height',
  'batch_size'
]
const VALUE_QUERY = /^\[(\d+):([^=\]]+)=(['"])([^'"]*)$/
const WIDGET_QUERY = /^\[(\d+):([^=\]]*)$/
const NODE_QUERY = /^\[([^:\]=]*)$/
const PLOT_LINE_QUERY = /^<[^<>[\]]*$/
const PLOT_LINE_LABELS = [
  ['Only Values Label', 'v_label'],
  ['Title and Values Label', 'tv_label'],
  ['ID, Title and Values Label', 'idtv_label']
]
const RANDOM_SEED = 'Random Seed'

function widgetsOptions(node) {
  const options = {}
  for (const w of node.widgets ?? []) {
    if (!w.type || !w.options || WIDGETS_TO_IGNORE.includes(w.name)) continue
    if (
      w.name === 'seed' ||
      (w.name === 'value' &&
        node.constructor.title?.toLowerCase() === 'seed')
    ) {
      options[w.name] = {
        [RANDOM_SEED]: `${w.options.max}/${w.options.min}/${w.options.step}`
      }
      continue
    }
    if (w.type === 'ttNhidden') {
      if (w.options.max) {
        options[w.name] = { [w.value]: null }
        continue
      }
      if (!w.options.values) {
        options[w.name] = { string: null }
        continue
      }
    }
    if (w.type.startsWith('converted') || w.type === 'button') continue
    if (w.type === 'toggle') {
      options[w.name] = { True: null, False: null }
      continue
    }
    if (['customtext', 'text', 'string'].includes(w.type)) {
      options[w.name] = { string: null }
      continue
    }
    if (w.type === 'number') {
      options[w.name] = { [w.value]: null }
      continue
    }
    const values =
      typeof w.options.values === 'function'
        ? w.options.values()
        : (w.options.values ?? [])
    options[w.name] = Object.fromEntries(
      Array.from(values, (value) => [value, null])
    )
  }
  return Object.keys(options).length ? options : null
}

function inputNodeIds(plotNode) {
  const graph = plotNode.graph
  const ids = []
  const toCheck = [plotNode.id]
  while (toCheck.length) {
    const current = graph.getNodeById(toCheck.pop())
    if (!current || XY_PLOT_TYPES.includes(current.type)) continue
    for (const input of current.inputs ?? []) {
      if (!input.link) continue
      const originId = graph.getLink(input.link)?.origin_id
      if (originId == null) continue
      ids.push(originId)
      if (!toCheck.includes(originId)) toCheck.push(originId)
    }
  }
  return ids
}

function plotNodes(xyNode) {
  const graph = xyNode.graph
  const linkId = xyNode.outputs?.[0]?.links?.[0]
  const plotNode = graph?.getNodeById(graph.getLink(linkId)?.target_id)
  const nodes = new Map()
  if (!plotNode) return nodes
  const add = (node) => {
    const options = widgetsOptions(node)
    if (options)
      nodes.set(`[${node.id}] - ${node.constructor.title}`, {
        nodeId: String(node.id),
        title: node.constructor.title,
        options
      })
  }
  add(plotNode)
  for (const id of inputNodeIds(plotNode)) {
    const node = graph.getNodeById(id)
    if (node && !XY_PLOT_TYPES.includes(node.type)) add(node)
  }
  return nodes
}

function nodeEntries(nodes) {
  return [...nodes]
    .filter(([, node]) => /^\d+$/.test(node.nodeId) && node.title)
    .map(([label, node]) => ({
      label,
      nodeId: node.nodeId,
      searchText: `${node.nodeId} ${node.title}`
    }))
}

function nodeOptions(nodes, nodeId) {
  return [...nodes.values()].find((node) => node.nodeId === nodeId)?.options
}

function rankEntries(entries, query, textOf = (entry) => entry) {
  const normalizedQuery = query.toLowerCase().trim()
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return entries
  return entries
    .map((entry) => {
      const normalizedValue = textOf(entry).toLowerCase()
      if (tokens.some((token) => !normalizedValue.includes(token))) return null
      let score = 0
      if (normalizedValue.includes(normalizedQuery)) score += 120
      if (normalizedValue.startsWith(normalizedQuery)) score += 60
      for (const token of tokens) {
        const tokenIndex = normalizedValue.indexOf(token)
        if (tokenIndex === 0) score += 24
        score += Math.max(0, 12 - Math.min(tokenIndex, 12))
      }
      const firstTokenIndex = normalizedValue.indexOf(tokens[0])
      return {
        entry,
        score,
        firstTokenIndex:
          firstTokenIndex === -1 ? Number.MAX_SAFE_INTEGER : firstTokenIndex,
        normalizedValue
      }
    })
    .filter(Boolean)
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.firstTokenIndex - b.firstTokenIndex ||
        a.normalizedValue.localeCompare(b.normalizedValue)
    )
    .map((item) => item.entry)
}

function randomSeed(range, random) {
  const [max, min, step] = range.split('/')
  const randMax = Math.min(1125899906842624, Number(max))
  const randMin = Math.max(0, Number(min))
  const randomRange = (randMax - Math.max(0, randMin)) / (Number(step) / 10)
  return (
    Math.floor(random() * randomRange) * (Number(step) / 10) + randMin
  )
}

function missingClosing(closing, textAfter) {
  for (let kept = 0; kept < closing.length; kept++)
    if (textAfter.startsWith(closing.slice(kept))) return closing.slice(0, kept)
  return closing
}

function openExpression(text, caret) {
  const before = text.slice(0, caret)
  const start = before.lastIndexOf('[')
  if (start === -1 || before.indexOf(']', start) !== -1) return null
  return { start, expression: before.slice(start) }
}

function expressionSuggestions(expression, textAfter, nodes, random) {
  const value = expression.match(VALUE_QUERY)
  if (value) {
    const [, nodeId, rawWidgetName, quote, valueQuery] = value
    const widgetName = rawWidgetName.trim()
    const options = nodeOptions(nodes, nodeId)
    const values =
      options?.[widgetName] ?? options?.[widgetName.replace(/\.append$/, '')]
    if (!values || typeof values !== 'object') return []
    const names = Object.keys(values).filter((v) => v && v !== 'string')
    const closing = missingClosing(`${quote}]`, textAfter)
    return rankEntries([...new Set(names)], valueQuery).map((name) => ({
      label: name,
      insert: `[${nodeId}:${widgetName}=${quote}${
        name === RANDOM_SEED ? randomSeed(values[name], random) : name
      }${closing}`
    }))
  }
  const widget = expression.match(WIDGET_QUERY)
  if (widget) {
    const [, nodeId, widgetQuery] = widget
    const names = Object.keys(nodeOptions(nodes, nodeId) ?? {}).filter(
      (name) => name && name !== 'string'
    )
    const separator = textAfter.startsWith('=') ? '' : "='"
    return rankEntries(names, widgetQuery).map((name) => ({
      label: name,
      insert: `[${nodeId}:${name}${separator}`
    }))
  }
  const node = expression.match(NODE_QUERY)
  if (node) {
    const separator = textAfter.startsWith(':') ? '' : ':'
    return rankEntries(
      nodeEntries(nodes),
      node[1],
      (entry) => entry.searchText
    ).map((entry) => ({
      label: entry.label,
      insert: `[${entry.nodeId}${separator}`
    }))
  }
  return []
}

function lastAxisNumber(text) {
  let opening = -1
  let closing = -1
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '[') depth++
    else if (text[i] === ']') depth--
    else if (text[i] === '<' && depth === 0) opening = i
    else if (text[i] === '>' && depth === 0) closing = i
  }
  const last = text.substring(opening + 1, closing).split(':')[0]
  const number = Number(last)
  return last && !isNaN(number) ? number : undefined
}

function plotLines(number, query, textAfter) {
  const newline = textAfter.startsWith('\n') ? '' : '\n'
  return rankEntries(PLOT_LINE_LABELS, query, ([label]) => label).map(
    ([label, key]) => ({
      label: `Add Plot Line: ${label}`,
      insert: `<${number}:${key}>${newline}`
    })
  )
}

/** The completions for the query ending at `caret` in one of `xyNode`'s plot boxes, as `{ label, insert }` items that replace the query. */
export function plotSuggestions({
  text,
  caret,
  query,
  xyNode,
  random = Math.random
}) {
  const queryStart = caret - query.length
  const textAfter = text.slice(caret)
  const nodes = plotNodes(xyNode)
  const open = openExpression(text, caret)
  if (open) {
    if (open.start < queryStart) return []
    const lead = text.slice(queryStart, open.start)
    return expressionSuggestions(open.expression, textAfter, nodes, random).map(
      ({ label, insert }) => ({ label, insert: lead + insert })
    )
  }
  if (text.trim() === '')
    return [
      ...plotLines(1, '', textAfter),
      ...nodeEntries(nodes).map((entry) => ({
        label: entry.label,
        insert: `<1:v_label>\n[${entry.nodeId}:`
      }))
    ]
  if (!PLOT_LINE_QUERY.test(query)) return []
  const rest = text.slice(0, queryStart) + textAfter
  const number = rest.trim() === '' ? 1 : lastAxisNumber(rest) + 1
  return isNaN(number) ? [] : plotLines(number, query.slice(1), textAfter)
}

function editedNode(graph, element, type) {
  if (!graph || !element) return undefined
  const host = element.closest?.('[data-node-id]')
  if (host) {
    const node = graph.getNodeById(host.getAttribute('data-node-id'))
    return node?.type === type ? node : undefined
  }
  return graph.nodes.find(
    (node) =>
      node.type === type &&
      node.widgets?.some((w) => w.element === element || w.inputEl === element)
  )
}

/** Completions for the plot box `element` of a `type` node in `graph`; none when the element is not one. */
export function focusedPlotSuggestions({
  graph,
  element,
  type,
  query,
  textAfter,
  random
}) {
  const xyNode = editedNode(graph, element, type)
  const text = element?.value
  if (!xyNode || typeof text !== 'string' || !text.endsWith(textAfter))
    return []
  const caret = text.length - textAfter.length
  if (text.slice(caret - query.length, caret) !== query) return []
  return plotSuggestions({ text, caret, query, xyNode, random })
}
