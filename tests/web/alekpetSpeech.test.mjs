import assert from 'node:assert/strict'
import { test } from 'node:test'

import { globalModuleHost } from './globalModuleHost.mjs'

const host = globalModuleHost('comfyui_custom_nodes_alekpet.js')
const PACK_SCRIPTS = [
  '/extensions/ComfyUI_Custom_Nodes_AlekPet/extras_speech_and_recognition.js',
  '/extensions/ComfyUI_Custom_Nodes_AlekPet/lib/extrasnode/extras_speech_and_recognation_widget.js'
]
host.serve(
  PACK_SCRIPTS[1],
  'export const SpeechSynthesis = globalThis.speechSynthesis\n' +
    'export const speakSynthesisUtterance = (text) => ({ text, voice: "chosen in the pack" })\n'
)
const PACK = { name: 'alekpet.ExtrasNode.SpeechAndRecognationSpeech' }
const CLIP = {
  name: 'CLIPTextEncode',
  input: { required: { text: ['STRING', { multiline: true }], clip: ['CLIP'] } }
}

const spoken = []
const synthesis = {
  speaking: false,
  speak: (utterance) => spoken.push(utterance),
  cancel: () => spoken.push('cancel')
}

function setGlobal(name, value) {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
}

async function load({
  enabled = true,
  packExtension = PACK,
  disabledExtensions = [],
  vueNodes = true,
  defs = [CLIP],
  workflow,
  canvas
} = {}) {
  setGlobal('localStorage', {
    getItem: (key) => (key === `Comfy.Settings.${PACK.name}` ? String(enabled) : null)
  })
  setGlobal('speechSynthesis', synthesis)
  const settings = new Map([
    ['Comfy.VueNodes.Enabled', vueNodes],
    ['Comfy.Extension.Disabled', disabledExtensions]
  ])
  const { extension, register } = await host.load({
    extensions: packExtension ? [packExtension] : [],
    settings,
    scripts: PACK_SCRIPTS,
    defs,
    workflow,
    canvas
  })
  const [action, recognize] = extension.widgetAugmentations
  return {
    register,
    action,
    recognize,
    settings,
    offered: (nodeType, widgetName) => action.target({ nodeType, widgetName })
  }
}

test('offers Speak text on the text areas the pack gives speech, on Vue nodes only', async () => {
  const defs = [
    CLIP,
    {
      name: 'Prompt',
      input: { optional: { prompt: ['STRING', { multiline: true }], seed: ['INT', {}] } },
      output: ['STRING']
    },
    { name: 'Note', input: { optional: { note: ['STRING', { multiline: true }] } }, output: ['IMAGE'] },
    {
      name: 'Wired',
      input: { required: { text: ['STRING', { multiline: true, forceInput: true }], title: ['STRING', {}] } },
      output: ['STRING']
    }
  ]
  const { offered, settings } = await load({ defs })
  assert.equal(offered('CLIPTextEncode', 'text'), true)
  assert.equal(offered('CLIPTextEncode', 'clip'), false)
  assert.equal(offered('Prompt', 'prompt'), true)
  assert.equal(offered('Prompt', 'seed'), false)
  assert.equal(offered('Note', 'note'), false)
  assert.equal(offered('Wired', 'text'), false)
  assert.equal(offered('Wired', 'title'), false)
  settings.set('Comfy.VueNodes.Enabled', false)
  assert.equal(offered('CLIPTextEncode', 'text'), false)
  settings.set('Comfy.VueNodes.Enabled', true)
  setGlobal('speechSynthesis', undefined)
  assert.equal(offered('CLIPTextEncode', 'text'), false)
})

test('stands down unless the pack is installed with speech on and brings no action of its own', async () => {
  assert.equal((await load({ enabled: false })).offered('CLIPTextEncode', 'text'), false)
  assert.equal((await load({ packExtension: null })).offered('CLIPTextEncode', 'text'), false)
  const ownActions = { ...PACK, widgetAugmentations: [] }
  assert.equal((await load({ packExtension: ownActions })).offered('CLIPTextEncode', 'text'), false)
  assert.equal((await load({ disabledExtensions: [PACK.name] })).offered('CLIPTextEncode', 'text'), false)
})

test('keeps the pack state it started with until the page reloads, as the frontend does', async () => {
  const { offered, settings } = await load()
  settings.set('Comfy.Extension.Disabled', [PACK.name])
  assert.equal(offered('CLIPTextEncode', 'text'), true)
})

test('follows the definition as later extensions leave it, not as it was when this module saw it', async () => {
  const { register, offered } = await load()
  const later = { name: 'Later', input: { required: { prompt: ['STRING', {}] } } }
  await register(later)
  later.input.required.prompt[1].multiline = true
  assert.equal(offered('Later', 'prompt'), true)
})

test('forgets a text area a refreshed node definition no longer has', async () => {
  const { register, offered } = await load()
  await register({ name: 'CLIPTextEncode', input: { required: { clip: ['CLIP'] } } })
  assert.equal(offered('CLIPTextEncode', 'text'), false)
})

test('speaks when the pack turns on after start-up', async () => {
  const { register, action, offered } = await load({ packExtension: null })
  globalThis.fakeApp.extensions.push(PACK)
  await register(CLIP)
  spoken.length = 0
  assert.equal(offered('CLIPTextEncode', 'text'), true)
  action.transform('a red fox')
  assert.equal(spoken.length, 1)
})

test('speaks the text with the pack’s voice settings, or cancels speech already playing', async () => {
  const { action } = await load()
  spoken.length = 0
  assert.equal(action.label, 'Speak text')
  assert.equal(action.transform('a red fox'), 'a red fox')
  assert.equal(action.transform('  '), '  ')
  synthesis.speaking = true
  assert.equal(action.transform('a red fox'), 'a red fox')
  synthesis.speaking = false
  assert.deepEqual(spoken, [
    { text: 'a red fox', voice: 'chosen in the pack' },
    { text: 'This field is empty!', voice: 'chosen in the pack' },
    'cancel'
  ])
})

class FakeRecognition extends EventTarget {
  static started = []
  start() {
    FakeRecognition.started.push(this)
  }
  abort() {
    this.aborted = true
    this.dispatchEvent(new Event('end'))
  }
  hear(transcript) {
    this.dispatchEvent(Object.assign(new Event('result'), { results: [[{ transcript }]] }))
    this.dispatchEvent(new Event('end'))
  }
}

const SUBGRAPH_PROMPT = '11111111-2222-4333-8444-555555555555:5'

async function loadRecognition() {
  setGlobal('webkitSpeechRecognition', FakeRecognition)
  FakeRecognition.started = []
  const changes = []
  const prompt = {
    name: 'text',
    stored: 'a',
    get value() {
      return this.stored
    },
    set value(value) {
      changes.push(`set ${value}`)
      this.stored = value
    }
  }
  const nodes = new Map([[SUBGRAPH_PROMPT, { widgets: [{ name: 'clip', value: null }, prompt] }]])
  const { recognize } = await load({
    workflow: { nodeLocatorIdToNode: (locator) => nodes.get(locator) ?? null },
    canvas: { emitBeforeChange: () => changes.push('before'), emitAfterChange: () => changes.push('after') }
  })
  const widget = { nodeType: 'CLIPTextEncode', widgetName: 'text', nodeLocator: SUBGRAPH_PROMPT }
  return { recognize, widget, prompt, nodes, changes }
}

test('writes recognized speech into the widget it was asked from, as one undo step', async () => {
  const { recognize, widget, prompt, changes } = await loadRecognition()
  assert.equal(recognize.label, 'Recognize speech')
  assert.equal(recognize.target(widget), true)

  assert.equal(recognize.transform('a', { widget }), 'a')
  FakeRecognition.started[0].hear('a red fox')

  assert.equal(prompt.value, 'a red fox')
  assert.deepEqual(changes, ['before', 'set a red fox', 'after'])
})

test('leaves the widget alone when its node is gone or its text changed while listening', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  const { recognize, widget, prompt, nodes, changes } = await loadRecognition()

  recognize.transform('a', { widget })
  prompt.stored = 'typed meanwhile'
  FakeRecognition.started[0].hear('a red fox')
  recognize.transform('typed meanwhile', { widget })
  nodes.delete(SUBGRAPH_PROMPT)
  FakeRecognition.started[1].hear('a red fox')
  recognize.transform('typed meanwhile', { widget })
  FakeRecognition.started[2].hear('a red fox')

  assert.equal(prompt.value, 'typed meanwhile')
  assert.deepEqual(changes, [])
  assert.deepEqual(
    warn.mock.calls.map(({ arguments: [message] }) => message.replace(/^.*because /, '')),
    ['the text changed while listening', 'its node or widget is gone']
  )
})

test('a second click stops listening, and one without a node locator starts nothing', async () => {
  const { recognize, widget } = await loadRecognition()
  recognize.transform('a', { widget })
  recognize.transform('a', { widget })
  assert.equal(FakeRecognition.started.length, 1)
  assert.equal(FakeRecognition.started[0].aborted, true)
  recognize.transform('a', { widget: { ...widget, nodeLocator: undefined } })
  assert.equal(FakeRecognition.started.length, 1)
  setGlobal('webkitSpeechRecognition', undefined)
  assert.equal(recognize.target(widget), false)
})
