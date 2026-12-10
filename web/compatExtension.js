const TYPE_OF_HOOK = new Map([
  ['beforeRegisterNodeDef', (nodeType, nodeData) => nodeData.name],
  ['nodeCreated', (node) => node.comfyClass]
])

function ownWidgets(own, target) {
  const matches =
    typeof target === 'function'
      ? target
      : (widget) =>
          widget.nodeType === target?.nodeType &&
          widget.widgetName === target?.widgetName
  return (widget) => own.has(widget.nodeType) && matches(widget)
}

/**
 * The extension a web/<pack id>/ file registers: named `Comfy.Compat.<pack>.<name>`,
 * with per-node hooks and widget augmentations that act only on the folder's own stand-in types.
 */
export function scopedExtension({
  pack,
  name,
  types,
  widgetAugmentations,
  ...hooks
}) {
  const extensionName = `Comfy.Compat.${pack}.${name}`
  const own = new Set(types)
  for (const type of own)
    if (!type.endsWith(' (Compat)'))
      throw new Error(`${extensionName}: ${type} is not a compat type`)
  const extension = { name: extensionName }
  for (const [hook, run] of Object.entries(hooks)) {
    const typeOf = TYPE_OF_HOOK.get(hook)
    if (!typeOf)
      throw new Error(`${extensionName}: ${hook} is not a per-node hook`)
    extension[hook] = (...args) =>
      own.has(typeOf(...args)) ? run(...args) : undefined
  }
  if (widgetAugmentations !== undefined) {
    if (!Array.isArray(widgetAugmentations))
      throw new Error(`${extensionName}: widgetAugmentations must be a list`)
    extension.widgetAugmentations = widgetAugmentations.map(
      (augmentation) => ({
        ...augmentation,
        target: ownWidgets(own, augmentation.target)
      })
    )
  }
  return extension
}
