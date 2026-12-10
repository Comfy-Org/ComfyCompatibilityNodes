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
  if (typeof target.nodeType !== 'string' || typeof target.widgetName !== 'string')
    return `widget augmentation ${id} needs a target function or a nodeType and widgetName`
  if (!own.has(target.nodeType))
    return `widget augmentation ${id} targets ${target.nodeType}, which is not in types`
  return undefined
}

function scopedTarget(target, own) {
  if (typeof target === 'function') return (widget) => own.has(widget.nodeType) && target(widget)
  return Object.freeze({ nodeType: target?.nodeType, widgetName: target?.widgetName })
}

function scopedAugmentation(augmentation, own) {
  const { id, kind, target } = augmentation
  const scoped = { id, kind, target: scopedTarget(target, own) }
  for (const field of Object.keys(AUGMENTATION_FIELDS.get(kind) ?? {})) {
    const value = augmentation[field]
    scoped[field] = typeof value === 'function' ? value.bind(augmentation) : value
  }
  return Object.freeze(scoped)
}

function scopedAugmentations(extensionName, own, augmentations) {
  if (!Array.isArray(augmentations))
    throw new Error(`${extensionName}: widgetAugmentations must be a list`)
  const ids = new Set()
  return Array.from(augmentations, (augmentation) => {
    if (typeof augmentation !== 'object' || augmentation === null)
      throw new Error(`${extensionName}: each widget augmentation must be an object`)
    const scoped = scopedAugmentation(augmentation, own)
    const problem = augmentationProblem(scoped, own, ids)
    if (problem) throw new Error(`${extensionName}: ${problem}`)
    ids.add(scoped.id)
    return scoped
  })
}

/**
 * Named `Comfy.Compat.<pack>.<name>`; its hooks and widgetAugmentations reach only nodes of a type in `types`.
 * Throws on any other hook, a malformed widget augmentation, an empty or non-string pack or name, or unless `types` is a non-empty list of ` (Compat)` names.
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
