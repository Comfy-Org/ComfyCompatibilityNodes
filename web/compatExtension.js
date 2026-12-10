import { PACK_FOLDERS } from './packFolders.js'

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
