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
 * Throws on any other hook, on a pack or name that isn't a non-empty string,
 * or unless `types` lists only ` (Compat)` names.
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
