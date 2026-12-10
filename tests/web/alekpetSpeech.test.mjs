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
  defs = [CLIP]
} = {}) {
  setGlobal('localStorage', {
    getItem: (key) => (key === `Comfy.Settings.${PACK.name}` ? String(enabled) : null)
  })
  setGlobal('speechSynthesis', synthesis)
  const settings = new Map([
    ['Comfy.VueNodes.Enabled', vueNodes],
    ['Comfy.Extension.Disabled', disabledExtensions]
  ])
  const extension = await host.load({
    extensions: packExtension ? [packExtension] : [],
    settings,
    scripts: PACK_SCRIPTS,
    defs
  })
  const [action] = extension.widgetAugmentations
  return { extension, action, settings, offered: (nodeType, widgetName) => action.target({ nodeType, widgetName }) }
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

test('forgets a text area a refreshed node definition no longer has', async () => {
  const { extension, offered } = await load()
  await extension.beforeRegisterNodeDef({}, { name: 'CLIPTextEncode', input: { required: { clip: ['CLIP'] } } })
  assert.equal(offered('CLIPTextEncode', 'text'), false)
})

test('speaks when the pack turns on after start-up', async () => {
  const { extension, action, offered } = await load({ packExtension: null })
  globalThis.fakeApp.extensions.push(PACK)
  await extension.beforeRegisterNodeDef({}, CLIP)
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
