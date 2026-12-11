import { PACK_FOLDERS } from './packFolders.js'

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

function optionalFieldProblem(augmentation) {
  const { id, kind, delimiters, minQueryLength, openOnClick } = augmentation
  for (const [field, type] of Object.entries(OPTIONAL_AUGMENTATION_FIELDS.get(kind) ?? {}))
    if (augmentation[field] !== undefined && typeof augmentation[field] !== type)
      return `widget augmentation ${id} needs ${field} to be a ${type} when given`
  if (delimiters === '') return `widget augmentation ${id} needs delimiters to be non-empty when given`
  if (
    minQueryLength !== undefined &&
    !(Number.isInteger(minQueryLength) && (minQueryLength > 0 || (minQueryLength === 0 && openOnClick === true)))
  )
    return `widget augmentation ${id} needs minQueryLength to be a positive integer, or 0 with openOnClick`
  return undefined
}

function augmentationProblem(augmentation, ids, targetRule) {
  const { id, kind } = augmentation
  if (typeof id !== 'string' || !id)
    return 'each widget augmentation needs a non-empty string id'
  if (ids.has(id)) return `widget augmentation ${id} is listed twice`
  const fields = AUGMENTATION_FIELDS.get(kind)
  if (!fields) return `widget augmentation ${id} has an unknown kind`
  for (const [field, type] of Object.entries(fields))
    if (typeof augmentation[field] !== type)
      return `widget augmentation ${id} needs ${field} to be a ${type}`
  return optionalFieldProblem(augmentation) ?? targetRule.problem(augmentation)
}

function copiedAugmentation(augmentation, targetRule) {
  const { id, kind, target } = augmentation
  const copy = { id, kind, target: targetRule.scope(target) }
  for (const field of Object.keys(fieldsOf(kind))) {
    const value = augmentation[field]
    copy[field] = typeof value === 'function' ? Function.prototype.bind.call(value, augmentation) : value
  }
  return Object.freeze(copy)
}

function copiedAugmentationList(extensionName, augmentations, targetRule) {
  if (!Array.isArray(augmentations))
    throw new Error(`${extensionName}: widgetAugmentations must be a list`)
  const ids = new Set()
  return Array.from(augmentations, (augmentation) => {
    if (typeof augmentation !== 'object' || augmentation === null)
      throw new Error(`${extensionName}: each widget augmentation must be an object`)
    const copy = copiedAugmentation(augmentation, targetRule)
    const problem = augmentationProblem(copy, ids, targetRule)
    if (problem) throw new Error(`${extensionName}: ${problem}`)
    ids.add(copy.id)
    return copy
  })
}

function checkedName(helper, prefix, pack, name) {
  if (typeof pack !== 'string' || !pack || typeof name !== 'string' || !name)
    throw new Error(`${helper}: pack and name must be non-empty strings`)
  return `${prefix}${pack}.${name}`
}

/** `scope.hookGate(hook)` is the predicate on a hook's arguments that lets it run, or undefined for a refused hook. */
function builtExtension(extensionName, hooks, widgetAugmentations, scope) {
  const extension = { name: extensionName }
  for (const [hook, run] of Object.entries(hooks)) {
    const reaches = scope.hookGate(hook)
    if (!reaches) throw new Error(`${extensionName}: ${hook} ${scope.refusedHook}`)
    if (typeof run !== 'function') throw new Error(`${extensionName}: ${hook} must be a function`)
    extension[hook] = function (...args) {
      return reaches(...args) ? run.apply(this, args) : undefined
    }
  }
  if (widgetAugmentations !== undefined)
    extension.widgetAugmentations = copiedAugmentationList(extensionName, widgetAugmentations, scope.targetRule)
  return extension
}

function scopedTargetRule(own) {
  return {
    scope(target) {
      if (typeof target === 'function') return (widget) => own.has(widget.nodeType) && target(widget)
      return Object.freeze({ nodeType: target?.nodeType, widgetName: target?.widgetName })
    },
    problem({ id, target }) {
      if (typeof target === 'function') return undefined
      if (typeof target.nodeType !== 'string' || typeof target.widgetName !== 'string')
        return `widget augmentation ${id} needs a target function or a nodeType and widgetName`
      if (!own.has(target.nodeType))
        return `widget augmentation ${id} targets ${target.nodeType}, which is not in types`
      return undefined
    }
  }
}

function globalTargetRule(detect) {
  return {
    scope: (target) => (typeof target === 'function' ? (widget) => detect() && target(widget) : target),
    problem: ({ id, target }) =>
      typeof target === 'function' ? undefined : `widget augmentation ${id} needs a target function`
  }
}

/**
 * Named `Comfy.Compat.<pack>.<name>`; its hooks and widgetAugmentations run only for nodes of a type in `types`.
 * Throws at load on a bad pack, name, `types`, hook or widget augmentation.
 */
export function scopedExtension({ pack, name, types, widgetAugmentations, ...hooks }) {
  const extensionName = checkedName('scopedExtension', 'Comfy.Compat.', pack, name)
  if (!Array.isArray(types) || !types.length || [...types].some((type) => typeof type !== 'string'))
    throw new Error(`${extensionName}: types must list this folder's stand-ins`)
  const own = new Set(types)
  for (const type of own)
    if (!type.endsWith(' (Compat)'))
      throw new Error(`${extensionName}: ${type} is not a compat type`)
  return builtExtension(extensionName, hooks, widgetAugmentations, {
    hookGate(hook) {
      const typeOf = NODE_TYPE_FROM_HOOK_ARGS.get(hook)
      return typeOf && ((...args) => own.has(typeOf(...args)))
    },
    refusedHook: 'is not a per-node hook',
    targetRule: scopedTargetRule(own)
  })
}

/**
 * Named `Comfy.Compat.global.<pack>.<name>`, for a module README lists under global modules; its
 * beforeRegisterNodeDef and widgetAugmentations act only while the synchronous `detect()` returns true. The frontend
 * calls beforeRegisterNodeDef again for every extension when a late pack arrives, so work that needs the pack belongs
 * there. Throws at load on a bad pack, name, detect, hook or widget augmentation.
 */
export function globalExtension({ pack, name, detect, widgetAugmentations, ...hooks }) {
  const extensionName = checkedName('globalExtension', 'Comfy.Compat.global.', pack, name)
  if (typeof detect !== 'function') throw new Error(`${extensionName}: detect must be a function`)
  return builtExtension(extensionName, hooks, widgetAugmentations, {
    hookGate: (hook) => (hook === 'beforeRegisterNodeDef' ? () => detect() : undefined),
    refusedHook: 'is not a hook a global module may use',
    targetRule: globalTargetRule(detect)
  })
}

const PACK_FOLDER = /^\/extensions\/[^/]+\/$/

/**
 * Imports `path` from the one pack folder ComfyUI serves that also serves `entry`, at the URL the frontend loads it
 * from, so the caller shares that pack's module. Resolves undefined when no folder, or more than one, serves both;
 * rejects when the listing or the import fails.
 */
export async function importPackScript(api, entry, path) {
  const scripts = await api.getExtensions()
  const folders = scripts
    .filter((script) => script.endsWith(`/${entry}`))
    .map((script) => script.slice(0, -entry.length))
    .filter((folder) => PACK_FOLDER.test(folder) && scripts.includes(folder + path))
  return folders.length === 1 ? import(api.fileURL(folders[0] + path)) : undefined
}

const SCHEME = /^[a-z][a-z\d+.-]*:/i
const EXTENSION_ENTRY = /^\/extensions\/([^/]+)\/(.+)$/
const COMFY_OWN_PATH = /^(?:extensions|api|internal|scripts)\//

let loadedExtensions = null

function extensionList(api) {
  loadedExtensions ??= api
    .getExtensions()
    .then((extensions) => {
      if (!Array.isArray(extensions)) throw new Error('the extension list is not a list')
      return extensions
    })
    .catch((error) => {
      loadedExtensions = null
      throw error
    })
  return loadedExtensions
}

function isPlainPath(file) {
  return (
    typeof file === 'string' &&
    !SCHEME.test(file) &&
    !/[\\?#%\t\n\r]/.test(file) &&
    file.split('/').every((part) => part && part !== '.' && part !== '..')
  )
}

function decoded(text) {
  try {
    return decodeURIComponent(text)
  } catch {
    return null
  }
}

function isEntryFor(extension, folder, file) {
  const [, quotedFolder, path] = EXTENSION_ENTRY.exec(extension) ?? []
  return path === file && decoded(quotedFolder)?.toLowerCase() === folder.toLowerCase()
}

function foldersOf(helper, pack) {
  if (typeof pack !== 'string' || !Object.hasOwn(PACK_FOLDERS, pack))
    throw new Error(`${helper}: ${String(pack)} is not a compat pack id`)
  return PACK_FOLDERS[pack]
}

/** The original's module `file` (a plain path), the instance the extension loader imported from one of `pack`'s
 *  custom_nodes folders, else null. Rejects on bad arguments; a failed list or import warns and gives null. */
export async function originalModule(pack, file) {
  const folders = foldersOf('originalModule', pack)
  if (!isPlainPath(file))
    throw new Error(`originalModule: ${String(file)} is not a plain path inside the original's folder`)
  try {
    const { api } = await import('../../scripts/api.js')
    const extensions = await extensionList(api)
    for (const folder of folders) {
      const entry = extensions.find((extension) => isEntryFor(extension, folder, file))
      if (entry) return await import(api.fileURL(entry))
    }
    return null
  } catch (error) {
    console.warn(`originalModule: could not load ${file} from ${pack}`, error)
    return null
  }
}

/** The module the original serves from its own route at `path` (a plain path, not under extensions/, api/, internal/
 *  or scripts/), by the URL its own relative imports resolve to, so the same instance when it imports it relatively,
 *  else null. Rejects on bad arguments; a failed import warns and gives null. */
export async function originalRoute(pack, path) {
  foldersOf('originalRoute', pack)
  if (!isPlainPath(path) || COMFY_OWN_PATH.test(path))
    throw new Error(`originalRoute: ${String(path)} is not a plain path to the original's own route`)
  try {
    const { api } = await import('../../scripts/api.js')
    return await import(api.fileURL('/' + path))
  } catch (error) {
    console.warn(`originalRoute: could not load ${path} for ${pack}`, error)
    return null
  }
}
