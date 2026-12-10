import assert from 'node:assert/strict'
import { test } from 'node:test'

import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { globalExtension, importPackScript, scopedExtension } from '../../web/compatExtension.js'

const calls = []
const extension = scopedExtension({
  pack: 'comfyui-mxtoolkit',
  name: 'titleButtons',
  types: ['mxSeed (Compat)'],
  beforeRegisterNodeDef(nodeType, nodeData) {
    calls.push(nodeData.name)
  },
  nodeCreated(node) {
    calls.push(node.comfyClass)
  },
  loadedGraphNode(node) {
    calls.push(`loaded ${node.comfyClass}`)
  }
})

test('is named for its pack', () => {
  assert.equal(extension.name, 'Comfy.Compat.comfyui-mxtoolkit.titleButtons')
})

test('does nothing for any other type', async () => {
  calls.length = 0
  await extension.beforeRegisterNodeDef({}, { name: 'mxSeed' })
  await extension.beforeRegisterNodeDef({}, { name: 'mxStop (Compat)' })
  extension.nodeCreated({ comfyClass: 'KSampler' })
  extension.loadedGraphNode({ comfyClass: 'mxSeed' })
  assert.deepEqual(calls, [])
})

test('runs its hooks for its own types', async () => {
  calls.length = 0
  await extension.beforeRegisterNodeDef({}, { name: 'mxSeed (Compat)' })
  extension.nodeCreated({ comfyClass: 'mxSeed (Compat)' })
  extension.loadedGraphNode({ comfyClass: 'mxSeed (Compat)' })
  assert.deepEqual(calls, [
    'mxSeed (Compat)',
    'mxSeed (Compat)',
    'loaded mxSeed (Compat)'
  ])
})

test('passes on the host arguments, this and the hook result', async () => {
  const app = {}
  const nodeType = {}
  const nodeData = { name: 'A (Compat)' }
  let seen
  const scoped = scopedExtension({
    pack: 'p',
    name: 'n',
    types: ['A (Compat)'],
    async beforeRegisterNodeDef(...args) {
      await null
      seen = [this, ...args]
      return 'done'
    }
  })
  assert.equal(
    await scoped.beforeRegisterNodeDef.call(scoped, nodeType, nodeData, app),
    'done'
  )
  assert.deepEqual(seen, [scoped, nodeType, nodeData, app])
})

test('refuses app-wide hooks and types not named as stand-ins', () => {
  function scoped(options) {
    return () =>
      scopedExtension({ pack: 'p', name: 'n', types: ['A (Compat)'], ...options })
  }
  assert.throws(scoped({ setup() {} }), /setup is not a per-node hook/)
  assert.throws(scoped({ constructor() {} }), /not a per-node hook/)
  assert.throws(scoped({ types: ['KSampler'] }), /KSampler is not a compat type/)
  assert.throws(scoped({ types: ['A (Compat)', 'KSampler'] }), /KSampler is not a compat type/)
  assert.throws(scoped({ types: ['A (Compat) x'] }), /is not a compat type/)
  assert.throws(scoped({ types: ['A(Compat)'] }), /is not a compat type/)
  assert.throws(scoped({ types: [3] }), /Comfy\.Compat\.p\.n: types must list/)
  assert.throws(scoped({ types: [Symbol('A (Compat)')] }), /Comfy\.Compat\.p\.n: types must list/)
  assert.throws(scoped({ types: [['A (Compat)']] }), /Comfy\.Compat\.p\.n: types must list/)
  assert.throws(
    scoped({ types: ['A (Compat)', , 'B (Compat)'] }),
    /Comfy\.Compat\.p\.n: types must list/
  )
  assert.throws(scoped({ name: undefined }), /scopedExtension: pack and name must be non-empty strings/)
  assert.throws(scoped({ name: '' }), /pack and name must be non-empty strings/)
  assert.throws(scoped({ pack: 3 }), /pack and name must be non-empty strings/)
  assert.throws(scoped({ name: Symbol('n') }), /pack and name must be non-empty strings/)
  assert.throws(scoped({ pack: '' }), /pack and name must be non-empty strings/)
  assert.throws(scoped({ types: undefined }), /types must list/)
  assert.throws(scoped({ types: [] }), /types must list/)
  assert.throws(scoped({ types: 'A (Compat)' }), /types must list/)
})

function hostWithWidgetAugmentations(extension, widget) {
  return (extension.widgetAugmentations ?? [])
    .filter(({ target }) =>
      typeof target === 'function'
        ? target(widget)
        : target.nodeType === widget.nodeType && target.widgetName === widget.widgetName
    )
    .map(({ id }) => id)
}

function hostWithoutWidgetAugmentations(extension) {
  return Object.keys(extension).filter((key) => typeof extension[key] === 'function')
}

const hint = { kind: 'hint', text: (value) => `${value.length} characters` }

test('a frontend with widget augmentations offers them on its own types only', () => {
  class WidgetTarget {
    get nodeType() {
      return 'A (Compat)'
    }
    get widgetName() {
      return 'text'
    }
  }
  const selected = []
  const extension = scopedExtension({
    pack: 'p',
    name: 'n',
    types: ['A (Compat)', 'B (Compat)'],
    widgetAugmentations: [
      { ...hint, id: 'fixed', target: new WidgetTarget() },
      {
        ...hint,
        id: 'chosen',
        target(widget) {
          selected.push({ nodeType: widget.nodeType, self: this })
          return widget.widgetName === 'text'
        }
      }
    ]
  })
  assert.deepEqual(hostWithWidgetAugmentations(extension, { nodeType: 'A (Compat)', widgetName: 'text' }), [
    'fixed',
    'chosen'
  ])
  assert.deepEqual(hostWithWidgetAugmentations(extension, { nodeType: 'B (Compat)', widgetName: 'text' }), [
    'chosen'
  ])
  assert.deepEqual(hostWithWidgetAugmentations(extension, { nodeType: 'A', widgetName: 'text' }), [])
  assert.deepEqual(hostWithWidgetAugmentations(extension, { nodeType: 'C (Compat)', widgetName: 'text' }), [])
  assert.deepEqual(selected, [
    { nodeType: 'A (Compat)', self: undefined },
    { nodeType: 'B (Compat)', self: undefined }
  ])
  assert.equal(extension.widgetAugmentations[1].text('abc'), '3 characters')
})

test('a frontend with widget augmentations gets the fields its kind uses and only the targets checked at load', () => {
  class Action {
    #label = 'Trim'
    id = 'action'
    kind = 'text-action'
    get label() {
      return this.#label
    }
    transform(value) {
      return `${this.#label}: ${value.trim()}`
    }
    target() {
      return true
    }
  }
  const target = { nodeType: 'A (Compat)', widgetName: 'text' }
  const fixed = { ...hint, id: 'fixed', target }
  const rewriting = {
    ...hint,
    id: 'rewriting',
    target: () => false,
    text() {
      this.target = () => true
    }
  }
  const original = new Action()
  const extension = scopedExtension({
    pack: 'p',
    name: 'n',
    types: ['A (Compat)'],
    widgetAugmentations: [original, fixed, rewriting]
  })
  const [action, offered, rewritten] = extension.widgetAugmentations
  Object.defineProperty(original, 'label', { value: 'Renamed' })
  Object.assign(original, { id: 'renamed', kind: 'hint', transform: () => 'replaced' })
  assert.equal(action.id, 'action')
  assert.equal(action.kind, 'text-action')
  assert.equal(action.label, 'Trim')
  assert.equal(action.transform(' x '), 'Trim: x')
  target.nodeType = 'KSampler'
  fixed.target = () => true
  rewritten.text('')
  assert.throws(() => Object.assign(rewritten, { target: () => true }), TypeError)
  assert.throws(() => Object.assign(offered.target, { nodeType: 'KSampler' }), TypeError)
  assert.deepEqual(
    hostWithWidgetAugmentations(extension, { nodeType: 'KSampler', widgetName: 'text' }),
    []
  )
  assert.deepEqual(
    hostWithWidgetAugmentations(extension, { nodeType: 'A (Compat)', widgetName: 'text' }),
    ['action', 'fixed']
  )
  const ownBind = Object.assign(() => 'own bind', { bind: () => 'not a function' })
  const [bound] = scopedExtension({
    pack: 'p',
    name: 'n',
    types: ['A (Compat)'],
    widgetAugmentations: [{ ...hint, id: 'h', text: ownBind, target: () => true }]
  }).widgetAugmentations
  assert.equal(bound.text(''), 'own bind')
})

test('a frontend without widget augmentations runs only the declared hooks', () => {
  const calls = []
  const options = {
    pack: 'p',
    name: 'n',
    types: ['A (Compat)'],
    widgetAugmentations: [{ ...hint, id: 'h', target: () => true }]
  }
  assert.deepEqual(hostWithoutWidgetAugmentations(scopedExtension(options)), [])
  const extension = scopedExtension({ ...options, nodeCreated: (node) => calls.push(node.comfyClass) })
  assert.deepEqual(hostWithoutWidgetAugmentations(extension), ['nodeCreated'])
  extension.nodeCreated({ comfyClass: 'A (Compat)' })
  assert.deepEqual(calls, ['A (Compat)'])
})

test('refuses widget augmentations the frontend would drop or that reach past its types', () => {
  function scoped(...widgetAugmentations) {
    return () => scopedExtension({ pack: 'p', name: 'n', types: ['A (Compat)'], widgetAugmentations })
  }
  const target = { nodeType: 'A (Compat)', widgetName: 'text' }
  assert.throws(
    () => scopedExtension({ pack: 'p', name: 'n', types: ['A (Compat)'], widgetAugmentations: { ...hint } }),
    /Comfy\.Compat\.p\.n: widgetAugmentations must be a list/
  )
  assert.throws(
    () => scopedExtension({ pack: 'p', name: 'n', types: ['A (Compat)'], widgetAugmentations: null }),
    /widgetAugmentations must be a list/
  )
  assert.throws(scoped(null), /must be an object/)
  assert.throws(scoped('h'), /must be an object/)
  assert.throws(
    () =>
      scopedExtension({
        pack: 'p',
        name: 'n',
        types: ['A (Compat)'],
        widgetAugmentations: [, { ...hint, id: 'h', target }]
      }),
    /must be an object/
  )
  assert.throws(scoped({ ...hint, target }), /needs a non-empty string id/)
  assert.throws(scoped({ ...hint, id: '', target }), /needs a non-empty string id/)
  assert.throws(scoped({ ...hint, id: 3, target }), /needs a non-empty string id/)
  assert.throws(
    scoped({ id: 'h', kind: 'text-action', label: 'Trim', target }),
    /h needs transform to be a function/
  )
  assert.throws(
    scoped({ id: 'h', kind: 'path-completion', parent: String, target }),
    /h needs suggest to be a function/
  )
  assert.throws(scoped({ ...hint, id: 'h', target }, { ...hint, id: 'h', target }), /h is listed twice/)
  let idReads = 0
  const renamedWhileRead = {
    ...hint,
    target,
    get id() {
      return idReads++ ? 'other' : 'h'
    }
  }
  assert.throws(scoped(renamedWhileRead, { ...hint, id: 'h', target }), /h is listed twice/)
  assert.throws(scoped({ ...hint, id: 'h', kind: 'menu', target }), /h has an unknown kind/)
  assert.throws(scoped({ id: 'h', kind: 'hint', text: 'x', target }), /h needs text to be a function/)
  assert.throws(
    scoped({ id: 'h', kind: 'text-action', label: 3, transform: String, target }),
    /h needs label to be a string/
  )
  assert.throws(
    scoped({ id: 'h', kind: 'path-completion', suggest: async () => ({}), target }),
    /h needs parent to be a function/
  )
  assert.throws(scoped({ id: 'h', kind: 'text-completion', target }), /h needs suggest to be a function/)
  assert.throws(scoped({ ...hint, id: 'h' }), /h needs a target function or a nodeType and widgetName/)
  assert.throws(scoped({ ...hint, id: 'h', target: { nodeType: 'A (Compat)' } }), /needs a target function/)
  assert.throws(
    scoped({ ...hint, id: 'h', target: { nodeType: 'KSampler', widgetName: 'text' } }),
    /h targets KSampler, which is not in types/
  )
  const targets = [{ nodeType: 'KSampler', widgetName: 'text' }, target]
  assert.throws(
    scoped({
      ...hint,
      id: 'h',
      get target() {
        return targets.shift()
      }
    }),
    /h targets KSampler, which is not in types/
  )
})

test('a text completion keeps the options the frontend reads and refuses ones it would drop', () => {
  const target = { nodeType: 'A (Compat)', widgetName: 'text' }
  const completion = { id: 'c', kind: 'text-completion', suggest: () => [], target }
  function scoped(options) {
    return () =>
      scopedExtension({
        pack: 'p',
        name: 'n',
        types: ['A (Compat)'],
        widgetAugmentations: [{ ...completion, ...options }]
      })
  }
  const [copy] = scoped({ delimiters: ',(', minQueryLength: 0, openOnClick: true })().widgetAugmentations
  assert.deepEqual([copy.delimiters, copy.minQueryLength, copy.openOnClick], [',(', 0, true])
  const [hintCopy] = scopedExtension({
    pack: 'p',
    name: 'n',
    types: ['A (Compat)'],
    widgetAugmentations: [{ ...hint, id: 'h', target, delimiters: 3 }]
  }).widgetAugmentations
  assert.equal('delimiters' in hintCopy, false)
  assert.throws(scoped({ delimiters: '' }), /c needs delimiters to be non-empty/)
  assert.throws(scoped({ delimiters: [','] }), /c needs delimiters to be a string when given/)
  assert.throws(scoped({ openOnClick: 'yes' }), /c needs openOnClick to be a boolean when given/)
  assert.throws(scoped({ minQueryLength: '2' }), /c needs minQueryLength to be a number when given/)
  assert.throws(scoped({ minQueryLength: 1.5 }), /c needs minQueryLength to be a positive integer/)
  assert.throws(scoped({ minQueryLength: -1 }), /c needs minQueryLength to be a positive integer/)
  assert.throws(scoped({ minQueryLength: 0 }), /c needs minQueryLength to be a positive integer, or 0 with openOnClick/)
})

test('a global module acts only while its pack is detected', async () => {
  let detected = false
  const calls = []
  const extension = globalExtension({
    pack: 'p',
    name: 'n',
    detect: () => detected,
    beforeRegisterNodeDef: (nodeType, nodeData) => calls.push(nodeData.name),
    widgetAugmentations: [{ ...hint, id: 'h', target: (widget) => widget.widgetName === 'text' }]
  })
  const widget = { nodeType: 'KSampler', widgetName: 'text' }
  assert.equal(extension.name, 'Comfy.Compat.global.p.n')
  await extension.beforeRegisterNodeDef({}, { name: 'KSampler' })
  assert.deepEqual(hostWithWidgetAugmentations(extension, widget), [])
  detected = true
  await extension.beforeRegisterNodeDef({}, { name: 'KSampler' })
  assert.deepEqual(calls, ['KSampler'])
  assert.deepEqual(hostWithWidgetAugmentations(extension, widget), ['h'])
  assert.deepEqual(hostWithWidgetAugmentations(extension, { ...widget, widgetName: 'seed' }), [])
})

test('refuses a global module without detection, with other hooks or with a fixed target', () => {
  function global(options) {
    return () => globalExtension({ pack: 'p', name: 'n', detect: () => true, ...options })
  }
  assert.throws(global({ name: '' }), /globalExtension: pack and name must be non-empty strings/)
  assert.throws(global({ detect: true }), /Comfy\.Compat\.global\.p\.n: detect must be a function/)
  assert.throws(global({ nodeCreated() {} }), /nodeCreated is not a hook a global module may use/)
  assert.throws(global({ setup() {} }), /setup is not a hook a global module may use/)
  assert.throws(global({ beforeRegisterNodeDef: 'record' }), /beforeRegisterNodeDef must be a function/)
  assert.throws(
    global({ widgetAugmentations: [{ ...hint, id: 'h', target: { nodeType: 'KSampler', widgetName: 'text' } }] }),
    /h needs a target function/
  )
  assert.throws(global({ widgetAugmentations: [{ ...hint, target: () => true }] }), /needs a non-empty string id/)
})

test('imports a pack script only from the one folder that serves it', async () => {
  const root = mkdtempSync(join(tmpdir(), 'pack-script-'))
  writeFileSync(join(root, 'words.mjs'), 'export const words = ["embedding:"]\n')
  function api(scripts) {
    return {
      getExtensions: async () => scripts,
      fileURL: (path) => `${pathToFileURL(join(root, 'words.mjs')).href}?${encodeURIComponent(path)}`
    }
  }
  const pack = ['/extensions/Pack/js/entry.js', '/extensions/Pack/js/words.js']
  const loaded = await importPackScript(api(pack), 'js/entry.js', 'js/words.js')
  assert.deepEqual(loaded.words, ['embedding:'])
  const fork = ['/extensions/Fork/js/entry.js', '/extensions/Fork/js/words.js']
  assert.equal(await importPackScript(api([...pack, ...fork]), 'js/entry.js', 'js/words.js'), undefined)
  assert.equal(await importPackScript(api(['/extensions/Pack/js/entry.js']), 'js/entry.js', 'js/words.js'), undefined)
  assert.equal(
    await importPackScript(
      api(['/extensions/Pack/sub/js/entry.js', '/extensions/Pack/sub/js/words.js']),
      'js/entry.js',
      'js/words.js'
    ),
    undefined
  )
})
