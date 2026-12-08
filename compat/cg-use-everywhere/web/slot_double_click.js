import { app } from '../../../../scripts/app.js'

const UE_TYPES = ['Seed Everywhere', 'Prompts Everywhere']

function isUseEverywhereNode(node) {
  const type = node?.comfyClass || node?.type
  if (node?.properties?.ue_convert) return true
  return !!type && (type.startsWith('Anything Everywhere') || UE_TYPES.includes(type))
}

function stopAtRow(event) {
  event.stopPropagation()
}

function guard(event) {
  if (event.detail !== 2 || !app.ui.settings.getSettingValue('Comfy.VueNodes.Enabled')) return
  const target = event.target
  if (!(target instanceof Element)) return
  const row = target.closest('.lg-slot, .lg-node-widget')
  if (!row) return
  const id = row.closest('[data-node-id]')?.getAttribute('data-node-id')
  const node = id == null ? undefined : app.canvas?.graph?.getNodeById(id)
  if (isUseEverywhereNode(node)) row.addEventListener('click', stopAtRow, { once: true })
}

app.registerExtension({
  name: 'ComfyCompatibilityNodes.cg-use-everywhere.slot-double-click',
  setup() {
    document.addEventListener('click', guard, { capture: true })
  }
})
