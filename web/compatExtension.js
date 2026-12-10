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

const OPTIONAL_AUGMENTATION_FIELDS = new Map([
  ['text-completion', { delimiters: 'string', minQueryLength: 'number', openOnClick: 'boolean' }]
])

function fieldsOf(kind) {
  return { ...AUGMENTATION_FIELDS.get(kind), ...OPTIONAL_AUGMENTATION_FIELDS.get(kind) }
}

function optionalFieldProblem({ id, kind, delimiters, minQueryLength, openOnClick }) {
  for (const [field, type] of Object.entries(OPTIONAL_AUGMENTATION_FIELDS.get(kind) ?? {})) {
    const value = { delimiters, minQueryLength, openOnClick }[field]
    if (value !== undefined && typeof value !== type)
      return `widget augmentation ${id} needs ${field} to be a ${type} when given`
  }
  if (delimiters === '') return `widget augmentation ${id} needs delimiters to be non-empty when given`
  if (
    minQueryLength !== undefined &&
    !(Number.isInteger(minQueryLength) && (minQueryLength > 0 || (minQueryLength === 0 && openOnClick === true)))
  )
    return `widget augmentation ${id} needs minQueryLength to be a positive integer, or 0 with openOnClick`
  return undefined
}

function augmentationProblem(augmentation, ids, targetProblem) {
  const { id, kind } = augmentation
  if (typeof id !== 'string' || !id)
    return 'each widget augmentation needs a non-empty string id'
  if (ids.has(id)) return `widget augmentation ${id} is listed twice`
  const fields = AUGMENTATION_FIELDS.get(kind)
  if (!fields) return `widget augmentation ${id} has an unknown kind`
  for (const [field, type] of Object.entries(fields))
    if (typeof augmentation[field] !== type)
      return `widget augmentation ${id} needs ${field} to be a ${type}`
  return optionalFieldProblem(augmentation) ?? targetProblem(augmentation)
}

function scopedTargetProblem(own) {
  return ({ id, target }) => {
    if (typeof target === 'function') return undefined
    if (typeof target.nodeType !== 'string' || typeof target.widgetName !== 'string')
      return `widget augmentation ${id} needs a target function or a nodeType and widgetName`
    if (!own.has(target.nodeType))
      return `widget augmentation ${id} targets ${target.nodeType}, which is not in types`
    return undefined
  }
}

function scopedTarget(own) {
  return (target) => {
    if (typeof target === 'function') return (widget) => own.has(widget.nodeType) && target(widget)
    return Object.freeze({ nodeType: target?.nodeType, widgetName: target?.widgetName })
  }
}

function copiedAugmentation(augmentation, scopeTarget) {
  const { id, kind, target } = augmentation
  const copy = { id, kind, target: scopeTarget(target) }
  for (const field of Object.keys(fieldsOf(kind))) {
    const value = augmentation[field]
    copy[field] = typeof value === 'function' ? Function.prototype.bind.call(value, augmentation) : value
  }
  return Object.freeze(copy)
}

function copiedAugmentationList(extensionName, augmentations, scopeTarget, targetProblem) {
  if (!Array.isArray(augmentations))
    throw new Error(`${extensionName}: widgetAugmentations must be a list`)
  const ids = new Set()
  return Array.from(augmentations, (augmentation) => {
    if (typeof augmentation !== 'object' || augmentation === null)
      throw new Error(`${extensionName}: each widget augmentation must be an object`)
    const copy = copiedAugmentation(augmentation, scopeTarget)
    const problem = augmentationProblem(copy, ids, targetProblem)
    if (problem) throw new Error(`${extensionName}: ${problem}`)
    ids.add(copy.id)
    return copy
  })
}

/**
 * Named `Comfy.Compat.<pack>.<name>`; its hooks and widgetAugmentations run only for nodes of a type in `types`.
 * Throws at load on a bad pack, name, `types`, hook or widget augmentation.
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
    extension.widgetAugmentations = copiedAugmentationList(
      extensionName,
      widgetAugmentations,
      scopedTarget(own),
      scopedTargetProblem(own)
    )
  return extension
}

const GLOBAL_HOOKS = new Set(['setup', 'beforeRegisterNodeDef'])

function globalTargetProblem({ id, target }) {
  return typeof target === 'function' ? undefined : `widget augmentation ${id} needs a target function`
}

/**
 * Named `Comfy.Compat.global.<pack>.<name>`, for a module README lists under global modules; its hooks and
 * widgetAugmentations act only while `detect()` is true. Throws at load on a bad pack, name, detect, hook or entry.
 */
export function globalExtension({ pack, name, detect, widgetAugmentations, ...hooks }) {
  if (typeof pack !== 'string' || !pack || typeof name !== 'string' || !name)
    throw new Error('globalExtension: pack and name must be non-empty strings')
  const extensionName = `Comfy.Compat.global.${pack}.${name}`
  if (typeof detect !== 'function') throw new Error(`${extensionName}: detect must be a function`)
  const extension = { name: extensionName }
  for (const [hook, run] of Object.entries(hooks)) {
    if (!GLOBAL_HOOKS.has(hook))
      throw new Error(`${extensionName}: ${hook} is not a hook a global module may use`)
    extension[hook] = function (...args) {
      return detect() ? run.apply(this, args) : undefined
    }
  }
  if (widgetAugmentations !== undefined)
    extension.widgetAugmentations = copiedAugmentationList(
      extensionName,
      widgetAugmentations,
      (target) => (typeof target === 'function' ? (widget) => detect() && target(widget) : target),
      globalTargetProblem
    )
  return extension
}

const PACK_FOLDER = /^\/extensions\/[^/]+\/$/

/**
 * Imports `path` from the one installed pack folder that also serves `entry`, at the URL the frontend loaded it
 * from, so the caller shares that pack's module. Resolves undefined when no folder, or more than one, serves both.
 */
export async function importPackScript(api, entry, path) {
  const scripts = await api.getExtensions()
  const folders = scripts
    .filter((script) => script.endsWith(`/${entry}`))
    .map((script) => script.slice(0, -entry.length))
    .filter((folder) => PACK_FOLDER.test(folder) && scripts.includes(folder + path))
  return folders.length === 1 ? import(api.fileURL(folders[0] + path)) : undefined
}
