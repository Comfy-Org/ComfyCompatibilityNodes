function comfyClassOf(node) {
  return node.comfyClass
}

const NODE_TYPE_FROM_HOOK_ARGS = new Map([
  ['beforeRegisterNodeDef', (nodeType, nodeData) => nodeData.name],
  ['nodeCreated', comfyClassOf],
  ['loadedGraphNode', comfyClassOf]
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
 * Named `Comfy.Compat.<pack>.<name>`; its hooks run only for nodes of a type in `types`.
 * Its widgetAugmentations target only widgets of those types. Throws on any other hook, an empty or non-string pack or name, a non-list widgetAugmentations, or unless `types` is a non-empty list of ` (Compat)` names.
 */
export function scopedExtension({ pack, name, types, widgetAugmentations, ...hooks }) {
  if (typeof pack !== 'string' || !pack || typeof name !== 'string' || !name)
    throw new Error('scopedExtension: pack and name must be non-empty strings')
  const extensionName = `Comfy.Compat.${pack}.${name}`
  if (!Array.isArray(types) || !types.length || [...types].some((type) => typeof type !== 'string'))
    throw new Error(`${extensionName}: types must list this folder's stand-ins`)
  const own = new Set(types)
  for (const type of own)
    if (!type.endsWith(' (Compat)'))
      throw new Error(`${extensionName}: ${type} is not a compat type`)
  const extension = { name: extensionName }
  for (const [hook, run] of Object.entries(hooks)) {
    const typeOf = NODE_TYPE_FROM_HOOK_ARGS.get(hook)
    if (!typeOf)
      throw new Error(`${extensionName}: ${hook} is not a per-node hook`)
    extension[hook] = function (...args) {
      return own.has(typeOf(...args)) ? run.apply(this, args) : undefined
    }
  }
  if (widgetAugmentations !== undefined) {
    if (!Array.isArray(widgetAugmentations))
      throw new Error(`${extensionName}: widgetAugmentations must be a list`)
    extension.widgetAugmentations = widgetAugmentations.map((augmentation) => ({
      ...augmentation,
      target: ownWidgets(own, augmentation.target)
    }))
  }
  return extension
}
