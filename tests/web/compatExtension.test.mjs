import assert from 'node:assert/strict'
import { test } from 'node:test'

import { scopedExtension } from '../../web/compatExtension.js'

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

test('widget augmentations target only widgets of its own types', () => {
  const suggest = () => ['x']
  const [byFunction, byWidget] = scopedExtension({
    pack: 'p',
    name: 'n',
    types: ['A (Compat)'],
    widgetAugmentations: [
      { id: 'f', kind: 'text-completion', suggest, target: () => true },
      {
        id: 'w',
        kind: 'hint',
        target: { nodeType: 'A (Compat)', widgetName: 'text' }
      }
    ]
  }).widgetAugmentations
  assert.equal(byFunction.suggest, suggest)
  assert.equal(byFunction.kind, 'text-completion')
  assert.equal(byFunction.target({ nodeType: 'A (Compat)', widgetName: 'any' }), true)
  assert.equal(byFunction.target({ nodeType: 'A', widgetName: 'any' }), false)
  assert.equal(byWidget.target({ nodeType: 'A (Compat)', widgetName: 'text' }), true)
  assert.equal(byWidget.target({ nodeType: 'A (Compat)', widgetName: 'other' }), false)
  assert.equal(byWidget.target({ nodeType: 'B (Compat)', widgetName: 'text' }), false)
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
  assert.throws(scoped({ widgetAugmentations: {} }), /must be a list/)
})
