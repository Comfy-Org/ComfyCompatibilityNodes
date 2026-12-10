import { api } from '../../../scripts/api.js'
import { app } from '../../../scripts/app.js'
import { globalExtension, importPackScript } from '../compatExtension.js'

const PACK_EXTENSION = 'alekpet.ExtrasNode.SpeechAndRecognationSpeech'
const speechEnabled = JSON.parse(localStorage.getItem(`Comfy.Settings.${PACK_EXTENSION}`) ?? 'false') === true
const spokenInputs = new Map()
let packModule
let packImport

function packSpeaksWithoutOwnActions() {
  const disabled = app.extensionManager.setting.get('Comfy.Extension.Disabled') ?? []
  const pack = app.extensions.find(({ name }) => name === PACK_EXTENSION)
  return (
    speechEnabled && pack !== undefined && !disabled.includes(PACK_EXTENSION) && pack.widgetAugmentations === undefined
  )
}

function importPackSpeech() {
  packImport ??= importPackScript(
    api,
    'extras_speech_and_recognition.js',
    'lib/extrasnode/extras_speech_and_recognation_widget.js'
  ).then(
    (module) => {
      packModule = module
      if (!module) console.warn(`${PACK_EXTENSION} speech was not found in exactly one served folder`)
    },
    (error) => console.warn(`${PACK_EXTENSION} speech could not be imported`, error)
  )
  return packImport
}

function isTextArea([type, options] = []) {
  return type === 'STRING' && options?.multiline === true && !options.forceInput
}

function recordSpokenWidgets(def) {
  const required = Object.values(def.input?.required ?? {})
  const textAreas = Object.entries({ ...def.input?.required, ...def.input?.optional }).filter(([, spec]) =>
    isTextArea(spec)
  )
  const nodeIsMultiString = required.some(isTextArea) || (textAreas.length > 0 && def.output?.includes('STRING'))
  spokenInputs.set(def.name, new Set(nodeIsMultiString ? textAreas.map(([input]) => input) : []))
}

function speak(value) {
  const { SpeechSynthesis, speakSynthesisUtterance } = packModule ?? {}
  if (!SpeechSynthesis) return value
  if (SpeechSynthesis.speaking) SpeechSynthesis.cancel()
  else SpeechSynthesis.speak(speakSynthesisUtterance(value.trim() === '' ? 'This field is empty!' : value))
  return value
}

app.registerExtension(
  globalExtension({
    pack: 'comfyui_custom_nodes_alekpet',
    name: 'speech',
    detect: packSpeaksWithoutOwnActions,
    beforeRegisterNodeDef(nodeType, def) {
      recordSpokenWidgets(def)
      return importPackSpeech()
    },
    widgetAugmentations: [
      {
        id: 'speak',
        kind: 'text-action',
        label: 'Speak text',
        target({ nodeType, widgetName }) {
          return (
            globalThis.speechSynthesis !== undefined &&
            app.extensionManager.setting.get('Comfy.VueNodes.Enabled') === true &&
            spokenInputs.get(nodeType)?.has(widgetName) === true
          )
        },
        transform: speak
      }
    ]
  })
)
