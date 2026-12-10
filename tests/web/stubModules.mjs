import { register } from 'node:module'

const HOOKS = `
let stubs
const dataModule = (source) => 'data:text/javascript,' + encodeURIComponent(source)
export function initialize(data) {
  stubs = data
}
export async function resolve(specifier, context, nextResolve) {
  if (Object.hasOwn(stubs.urls, specifier)) return { url: dataModule(stubs.urls[specifier]), shortCircuit: true }
  if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
    const { pathname } = new URL(specifier, context.parentURL)
    const path = Object.keys(stubs.paths).find((path) => pathname.endsWith(path))
    if (path) return { url: dataModule(stubs.paths[path]), shortCircuit: true }
  }
  return nextResolve(specifier, context)
}
`

/**
 * Serves `source` in place of a relative import whose path ends in a key of `paths`, such as '/scripts/api.js',
 * and of an import whose specifier is a key of `urls`. Call it before importing the code under test.
 */
export function stubModules({ paths = {}, urls = {} }) {
  register('data:text/javascript,' + encodeURIComponent(HOOKS), { data: { paths, urls } })
}
