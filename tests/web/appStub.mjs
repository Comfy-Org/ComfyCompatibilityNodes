import { registerHooks } from 'node:module'

export const registered = []

export const app = {
  registerExtension(extension) {
    registered.push(extension)
  }
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('/scripts/app.js')) return { url: import.meta.url, shortCircuit: true }
    return nextResolve(specifier, context)
  }
})
