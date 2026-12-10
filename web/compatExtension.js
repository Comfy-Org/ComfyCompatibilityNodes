function comfyClassOf(node) {
  return node.comfyClass
}

const NODE_TYPE_FROM_HOOK_ARGS = new Map([
  ['beforeRegisterNodeDef', (nodeType, nodeData) => nodeData.name],
  ['nodeCreated', comfyClassOf],
  ['loadedGraphNode', comfyClassOf]
])

/**
 * Named `Comfy.Compat.<pack>.<name>`; its hooks run only for nodes of a type in `types`.
 * Throws on any other hook, an empty or non-string pack or name, or unless `types` is a non-empty list of ` (Compat)` names.
 */
export function scopedExtension({ pack, name, types, ...hooks }) {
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
  return extension
}

const SCHEME = /^[a-z][a-z\d+.-]*:/i
const EXTENSION_ENTRY = /^\/extensions\/([^/]+)\/(.+)$/

let loadedExtensions = null

function extensionList(api) {
  loadedExtensions ??= api.getExtensions().catch((error) => {
    loadedExtensions = null
    throw error
  })
  return loadedExtensions
}

function isPlainPath(file) {
  return (
    typeof file === 'string' &&
    !!file &&
    !file.startsWith('/') &&
    !SCHEME.test(file) &&
    !/[\\?#]/.test(file) &&
    file.split('/').every((part) => part && part !== '.' && part !== '..')
  )
}

function isEntryFor(extension, folder, file) {
  const [, quotedFolder, path] = EXTENSION_ENTRY.exec(extension) ?? []
  return path === file && decodeURIComponent(quotedFolder).toLowerCase() === folder.toLowerCase()
}

/**
 * The original pack's loaded module `file`, imported by the URL the extension loader used, so it is that same instance; null if no folder in `folders` loaded it.
 * `folders` are the names ComfyUI serves the original under (its PACK's cnr_id and other_folders); `file` is a plain path inside that folder, or this throws.
 * A failure to list or import the module is also null, with a console warning.
 */
export function originalModule(folders, file) {
  if (!Array.isArray(folders) || !folders.length || folders.some((folder) => typeof folder !== 'string' || !folder))
    throw new Error("originalModule: folders must list the original's folder names")
  if (!isPlainPath(file))
    throw new Error(`originalModule: ${String(file)} is not a plain path inside the original's folder`)
  return import('../../scripts/api.js')
    .then(async ({ api }) => {
      const extensions = await extensionList(api)
      for (const folder of folders) {
        const entry = extensions.find((extension) => isEntryFor(extension, folder, file))
        if (entry) return await import(api.fileURL(entry))
      }
      return null
    })
    .catch((error) => {
      console.warn(`originalModule: could not load ${file} from ${folders.join(', ')}`, error)
      return null
    })
}
