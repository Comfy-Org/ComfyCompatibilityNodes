const TYPE_OF_HOOK = new Map([
  ['beforeRegisterNodeDef', (nodeType, nodeData) => nodeData.name],
  ['nodeCreated', (node) => node.comfyClass],
  ['loadedGraphNode', (node) => node.comfyClass]
])

/**
 * The extension a web/<pack id>/ file registers: named `Comfy.Compat.<pack>.<name>`,
 * with per-node hooks that run only for nodes whose type is in `types`. Throws on any
 * other hook, or on a type that doesn't end in ` (Compat)`.
 */
export function scopedExtension({ pack, name, types, ...hooks }) {
  const extensionName = `Comfy.Compat.${pack}.${name}`
  if (!Array.isArray(types) || types.length === 0)
    throw new Error(`${extensionName}: types must list this folder's stand-ins`)
  const own = new Set(types)
  for (const type of own)
    if (typeof type !== 'string' || !type.endsWith(' (Compat)'))
      throw new Error(`${extensionName}: ${type} is not a compat type`)
  const extension = { name: extensionName }
  for (const [hook, run] of Object.entries(hooks)) {
    const typeOf = TYPE_OF_HOOK.get(hook)
    if (!typeOf)
      throw new Error(`${extensionName}: ${hook} is not a per-node hook`)
    extension[hook] = function (...args) {
      return own.has(typeOf(...args)) ? run.apply(this, args) : undefined
    }
  }
  return extension
}
