function comfyClassOf(node) {
  return node.comfyClass
}

const NODE_TYPE_FROM_HOOK_ARGS = new Map([
  ['beforeRegisterNodeDef', (nodeType, nodeData) => nodeData.name],
  ['nodeCreated', comfyClassOf],
  ['loadedGraphNode', comfyClassOf]
])

const AUGMENTATION_FIELDS = new Map([
  ['text-completion', { suggest: 'function' }],
  ['hint', { text: 'function' }],
  ['text-action', { label: 'string', transform: 'function' }],
  ['path-completion', { suggest: 'function', parent: 'function' }]
])

function augmentationProblem(augmentation, own, ids) {
  if (typeof augmentation !== 'object' || augmentation === null)
    return 'each widget augmentation must be an object'
  const { id, kind, target } = augmentation
  if (typeof id !== 'string' || !id)
    return 'each widget augmentation needs a non-empty string id'
  if (ids.has(id)) return `widget augmentation ${id} is listed twice`
  const fields = AUGMENTATION_FIELDS.get(kind)
  if (!fields) return `widget augmentation ${id} has an unknown kind`
  for (const [field, type] of Object.entries(fields))
    if (typeof augmentation[field] !== type)
      return `widget augmentation ${id} needs ${field} to be a ${type}`
  if (typeof target === 'function') return undefined
  if (typeof target?.nodeType !== 'string' || typeof target.widgetName !== 'string')
    return `widget augmentation ${id} needs a target function or a nodeType and widgetName`
  if (!own.has(target.nodeType))
    return `widget augmentation ${id} targets ${target.nodeType}, which is not in types`
  return undefined
}

function scopedAugmentations(extensionName, own, augmentations) {
  if (!Array.isArray(augmentations))
    throw new Error(`${extensionName}: widgetAugmentations must be a list`)
  const ids = new Set()
  return Array.from(augmentations, (augmentation) => {
    const problem = augmentationProblem(augmentation, own, ids)
    if (problem) throw new Error(`${extensionName}: ${problem}`)
    ids.add(augmentation.id)
    const { target } = augmentation
    if (typeof target !== 'function') return augmentation
    return {
      ...augmentation,
      target: (widget) => own.has(widget.nodeType) && target(widget)
    }
  })
}

/**
 * Named `Comfy.Compat.<pack>.<name>`; its hooks run only for nodes of a type in `types`, and its
 * widgetAugmentations reach only widgets of those types.
 * Throws on any other hook, an empty or non-string pack or name, a malformed widget augmentation, or unless
 * `types` is a non-empty list of ` (Compat)` names.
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
  if (widgetAugmentations !== undefined)
    extension.widgetAugmentations = scopedAugmentations(extensionName, own, widgetAugmentations)
  return extension
}
