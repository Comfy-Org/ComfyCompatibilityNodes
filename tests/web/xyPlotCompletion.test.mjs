import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

import { plotSuggestions } from '../../web/comfyui_tinyterranodes/xy_plot_completion.js'

const STAND_IN = 'ttN advanced xyPlot (Compat)'
const APP_STUB = 'stub:app'
globalThis.compatApp = { registered: [], canvas: { graph: null } }
globalThis.compatApp.registerExtension = (extension) =>
  globalThis.compatApp.registered.push(extension)
registerHooks({
  resolve: (specifier, context, nextResolve) =>
    specifier.endsWith('/scripts/app.js')
      ? { url: APP_STUB, shortCircuit: true }
      : nextResolve(specifier, context),
  load: (url, context, nextLoad) =>
    url === APP_STUB
      ? {
          format: 'module',
          source: 'export const app = globalThis.compatApp',
          shortCircuit: true
        }
      : nextLoad(url, context)
})
await import('../../web/comfyui_tinyterranodes/xy_plot_adv.js')
const [extension] = globalThis.compatApp.registered
const [plot] = extension.widgetAugmentations

function node(id, type, title, { widgets = [], inputs = [], outputs = [] } = {}) {
  return { id, type, constructor: { title }, widgets, inputs, outputs }
}

function widget(name, type, value, options = {}) {
  return { name, type, value, options }
}

function graphOf(nodes, links) {
  const graph = {
    nodes,
    getNodeById: (id) => nodes.find((n) => String(n.id) === String(id)) ?? null,
    getLink: (id) => links[id]
  }
  for (const n of nodes) n.graph = graph
  return graph
}

const plotBox = widget('x_plot', 'customtext', '', {})
const xyPlot = node(1, STAND_IN, 'advanced xyPlot (compatible)', {
  widgets: [widget('grid_spacing', 'number', 0), plotBox],
  outputs: [{ links: [10] }]
})
const sampler = node(5, 'ttN pipeKSampler', 'pipeKSampler', {
  inputs: [{ link: 11 }, { link: 10 }],
  widgets: [
    widget('seed', 'number', 3, { min: 0, max: 1000, step: 10 }),
    widget('control_after_generate', 'combo', 'fixed', { values: ['fixed'] }),
    widget('steps', 'number', 20),
    widget('sampler_name', 'combo', 'euler', {
      values: ['heun', 'euler_ancestral', 'euler', 'dpmpp_2m']
    }),
    widget('add_noise', 'toggle', true),
    widget('run', 'button', null)
  ]
})
const loader = node(3, 'ttN pipeLoader', 'pipeLoader', {
  inputs: [{ link: 12 }],
  widgets: [
    widget('ckpt_name', 'combo', 'a', { values: () => ['a.safetensors', 'b.safetensors'] }),
    widget('empty_latent_width', 'number', 512)
  ]
})
const prompt = node(4, 'PrimitiveString', 'Prompt', {
  widgets: [widget('text', 'customtext', '')]
})
const graph = graphOf([xyPlot, sampler, loader, prompt], {
  10: { origin_id: 1, target_id: 5 },
  11: { origin_id: 3, target_id: 5 },
  12: { origin_id: 4, target_id: 3 }
})

function queryAt(text, caret) {
  const before = text.slice(0, caret)
  return before.slice(before.lastIndexOf('\n') + 1).trimStart()
}

function suggest(text, caret = text.length, xyNode = xyPlot) {
  return plotSuggestions({
    text,
    caret,
    query: queryAt(text, caret),
    xyNode,
    random: () => 0.5
  })
}

function choose(text, label, caret = text.length) {
  const item = suggest(text, caret).find((entry) => entry.label === label)
  assert.ok(item, `${label} is offered`)
  const from = caret - queryAt(text, caret).length
  return text.slice(0, from) + item.insert + text.slice(caret)
}

const labels = (items) => items.map((item) => item.label)
const inserts = (items) => items.map((item) => item.insert)

test('a click in the empty box lists Add Plot Line and the plot nodes', () => {
  assert.deepEqual(suggest(''), [
    { label: 'Add Plot Line: Only Values Label', insert: '<1:v_label>\n' },
    { label: 'Add Plot Line: Title and Values Label', insert: '<1:tv_label>\n' },
    { label: 'Add Plot Line: ID, Title and Values Label', insert: '<1:idtv_label>\n' },
    { label: '[5] - pipeKSampler', insert: '<1:v_label>\n[5:' },
    { label: '[3] - pipeLoader', insert: '<1:v_label>\n[3:' },
    { label: '[4] - Prompt', insert: '<1:v_label>\n[4:' }
  ])
})

test('an unconnected xyPlot offers only Add Plot Line', () => {
  const alone = node(9, STAND_IN, 'advanced xyPlot (compatible)', { outputs: [{ links: [] }] })
  graphOf([alone], {})
  assert.deepEqual(labels(suggest('', 0, alone)), [
    'Add Plot Line: Only Values Label',
    'Add Plot Line: Title and Values Label',
    'Add Plot Line: ID, Title and Values Label'
  ])
})

test('the node context lists node ids and ranks them by id and title', () => {
  assert.deepEqual(suggest('<1:v_label>\n['), [
    { label: '[5] - pipeKSampler', insert: '[5:' },
    { label: '[3] - pipeLoader', insert: '[3:' },
    { label: '[4] - Prompt', insert: '[4:' }
  ])
  assert.deepEqual(labels(suggest('<1:v_label>\n[load')), ['[3] - pipeLoader'])
  assert.deepEqual(labels(suggest('<1:v_label>\n[4')), ['[4] - Prompt'])
  assert.deepEqual(labels(suggest('<1:v_label>\n[ p')), [
    '[3] - pipeLoader',
    '[4] - Prompt',
    '[5] - pipeKSampler'
  ])
})

test('the widget context lists the node widgets the pack offers', () => {
  assert.deepEqual(labels(suggest('[5:')), ['seed', 'steps', 'sampler_name', 'add_noise'])
  assert.deepEqual(labels(suggest('[3:')), ['ckpt_name'])
  assert.deepEqual(suggest('[5:st'), [{ label: 'steps', insert: "[5:steps='" }])
  assert.deepEqual(suggest('[7:'), [])
})

test('the value context lists the widget values, ranked by the typed value', () => {
  assert.deepEqual(suggest("[5:sampler_name='eu"), [
    { label: 'euler', insert: "[5:sampler_name='euler']" },
    { label: 'euler_ancestral', insert: "[5:sampler_name='euler_ancestral']" },
    { label: 'heun', insert: "[5:sampler_name='heun']" }
  ])
  assert.deepEqual(labels(suggest("[5:sampler_name='pp 2")), ['dpmpp_2m'])
  assert.deepEqual(labels(suggest("[5:sampler_name='")), ['heun', 'euler_ancestral', 'euler', 'dpmpp_2m'])
  assert.deepEqual(inserts(suggest('[5:steps="')), ['[5:steps="20"]'])
  assert.deepEqual(labels(suggest("[5:add_noise='")), ['True', 'False'])
  assert.deepEqual(labels(suggest("[3:ckpt_name='")), ['a.safetensors', 'b.safetensors'])
  assert.deepEqual(labels(suggest("[5:sampler_name.append='eul")), ['euler', 'euler_ancestral'])
  assert.deepEqual(suggest("[4:text='"), [])
})

test('Random Seed inserts a random seed from the widget range', () => {
  assert.deepEqual(suggest("[5:seed='"), [{ label: 'Random Seed', insert: "[5:seed='500']" }])
})

test('an expression keeps the text before it on the line', () => {
  assert.deepEqual(inserts(suggest("  <1:v_label> [5:steps='")), ["<1:v_label> [5:steps='20']"])
  assert.deepEqual(suggest("[5:steps=\n'"), [])
})

test('closing text already after the caret is not inserted again', () => {
  const at = (text, after) => inserts(suggest(text + after, text.length))
  assert.deepEqual(at("[5:steps='", "']"), ["[5:steps='20"])
  assert.deepEqual(at("[5:steps='", ']'), ["[5:steps='20'"])
  assert.deepEqual(at('[5:steps="', '"]\n[3:'), ['[5:steps="20'])
  assert.deepEqual(at('[5:st', "='20']"), ['[5:steps'])
  assert.deepEqual(at('[', ":steps='20']"), ['[5', '[3', '[4'])
  assert.deepEqual(at("<1:v_label>\n[5:steps='20']\n<", '\n'), [
    '<2:v_label>',
    '<2:tv_label>',
    '<2:idtv_label>'
  ])
})

test('Add Plot Line numbers the next axis after the last one', () => {
  const text = "<1:v_label>\n[5:steps='20']\n<2:tv_label>\n[3:ckpt_name='<a>']\n"
  assert.deepEqual(inserts(suggest(text + '<')), ['<3:v_label>\n', '<3:tv_label>\n', '<3:idtv_label>\n'])
  assert.deepEqual(suggest(text + '<t'), [
    { label: 'Add Plot Line: Title and Values Label', insert: '<3:tv_label>\n' },
    { label: 'Add Plot Line: ID, Title and Values Label', insert: '<3:idtv_label>\n' }
  ])
  assert.deepEqual(inserts(suggest('<')), ['<1:v_label>\n', '<1:tv_label>\n', '<1:idtv_label>\n'])
  assert.deepEqual(suggest("[5:steps='20']\n<"), [])
  assert.deepEqual(suggest(text + '<3'), [])
})

test('a filled box offers nothing outside an expression or a new plot line', () => {
  const text = "<1:v_label>\n[5:steps='20']\n"
  assert.deepEqual(suggest(text), [])
  assert.deepEqual(suggest(text + 'steps'), [])
  assert.deepEqual(suggest(text, 0), [])
  assert.deepEqual(suggest("[5:steps='20'"), [])
})

test('choosing a node, then a widget, then a value writes one plot point', () => {
  let text = choose('', '[5] - pipeKSampler')
  assert.equal(text, '<1:v_label>\n[5:')
  text = choose(text, 'steps')
  assert.equal(text, "<1:v_label>\n[5:steps='")
  text = choose(text, '20')
  assert.equal(text, "<1:v_label>\n[5:steps='20']")
})

test('the provider targets only the stand-in plot boxes and opens on click', () => {
  assert.equal(extension.name, 'Comfy.Compat.comfyui_tinyterranodes.xyPlotCompletion')
  assert.deepEqual(
    { ...plot, target: undefined, suggest: undefined },
    {
      id: 'plot',
      kind: 'text-completion',
      target: undefined,
      suggest: undefined,
      delimiters: '\n',
      minQueryLength: 0,
      openOnClick: true
    }
  )
  for (const widgetName of ['x_plot', 'y_plot', 'z_plot'])
    assert.equal(plot.target({ nodeType: STAND_IN, widgetName }), true)
  assert.equal(plot.target({ nodeType: STAND_IN, widgetName: 'grid_spacing' }), false)
  assert.equal(plot.target({ nodeType: 'ttN advanced xyPlot', widgetName: 'x_plot' }), false)
  assert.equal(plot.target({ nodeType: 'CLIPTextEncode', widgetName: 'x_plot' }), false)
})

test('suggest answers for the focused plot box of a stand-in in the shown graph', () => {
  globalThis.compatApp.canvas.graph = graph
  const inNode = (id, value) => ({
    value,
    closest: (selector) =>
      selector === '[data-node-id]' ? { getAttribute: () => String(id) } : null
  })
  const ask = (element, query = '[', textAfter = '') => {
    globalThis.document = { activeElement: element }
    return labels(plot.suggest(query, { widget: { nodeType: STAND_IN, widgetName: 'x_plot' }, textAfter }))
  }
  const nodeLabels = ['[5] - pipeKSampler', '[3] - pipeLoader', '[4] - Prompt']

  assert.deepEqual(ask(inNode(1, '[')), nodeLabels)
  assert.deepEqual(ask(inNode(5, '[')), [])
  assert.deepEqual(ask(inNode(1, '[x'), '[', 'x'), nodeLabels)
  assert.deepEqual(ask(inNode(1, '[5:'), '[', '5:'), nodeLabels)
  assert.deepEqual(ask(inNode(1, 'other')), [])

  const classic = { value: '[', closest: () => null }
  plotBox.element = classic
  assert.deepEqual(ask(classic), nodeLabels)
  assert.deepEqual(ask({ value: '[', closest: () => null }), [])
  assert.deepEqual(ask(null), [])

  globalThis.compatApp.canvas.graph = null
  assert.deepEqual(ask(classic), [])
})

test('typing reaches every node, widget and value within the eight suggestions shown', () => {
  const values = [
    ...Array.from({ length: 296 }, (_, i) => `model_v2_fp16_${String(i).padStart(3, '0')}.safetensors`),
    'model_v2_fp16_pruned',
    'model_v2_fp16',
    'model_v2',
    'model'
  ]
  const loaders = Array.from({ length: 12 }, (_, i) =>
    node(100 + i, 'ttN pipeLoader', i === 0 ? 'Loader' : `Loader ${i}`, {
      widgets: [
        widget('ckpt_name', 'combo', values[0], { values }),
        ...Array.from({ length: 10 }, (_, w) => widget(`strength_${w}`, 'number', w / 10))
      ]
    })
  )
  const plotTarget = node(50, 'ttN pipeKSampler', 'pipeKSampler', {
    inputs: [{ link: 30 }, ...loaders.map((_, i) => ({ link: 40 + i }))],
    widgets: [widget('steps', 'number', 20)]
  })
  const xy = node(60, STAND_IN, 'advanced xyPlot (compatible)', { outputs: [{ links: [30] }] })
  graphOf([xy, plotTarget, ...loaders], {
    30: { origin_id: 60, target_id: 50 },
    ...Object.fromEntries(loaders.map((loader, i) => [40 + i, { origin_id: loader.id, target_id: 50 }]))
  })
  const shown = (text) => labels(suggest(text, text.length, xy)).slice(0, 8)

  for (const target of [plotTarget, ...loaders]) {
    const label = `[${target.id}] - ${target.constructor.title}`
    assert.ok(shown(`[${target.id}`).includes(label), `typing its id reaches ${label}`)
    assert.ok(shown(`[${target.constructor.title}`).includes(label), `typing its title reaches ${label}`)
  }
  for (const { name } of loaders[0].widgets)
    assert.ok(shown(`[100:${name}`).includes(name), `typing ${name} reaches it`)
  for (const value of values)
    assert.ok(shown(`[100:ckpt_name='${value}`).includes(value), `typing ${value} reaches it`)
})
