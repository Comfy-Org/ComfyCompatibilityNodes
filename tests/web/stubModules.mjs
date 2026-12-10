import { register } from 'node:module'

const HOOKS = `
let stubs
const dataModule = (source) => 'data:text/javascript,' + encodeURIComponent(source)
const asModule = (url) => ({ url, shortCircuit: true, ...(stubs.esmUnder.some((dir) => url.startsWith(dir)) && { format: 'module' }) })
const served = (source) => (source.startsWith('file:') ? asModule(source) : { url: dataModule(source), shortCircuit: true })
export function initialize(data) {
  stubs = data
}
export async function resolve(specifier, context, nextResolve) {
  if (Object.hasOwn(stubs.urls, specifier)) return served(stubs.urls[specifier])
  if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
    const { pathname } = new URL(specifier, context.parentURL)
    const path = Object.keys(stubs.paths).find((path) => pathname.endsWith(path))
    if (path) return served(stubs.paths[path])
  }
  const resolved = await nextResolve(specifier, context)
  return stubs.esmUnder.some((dir) => resolved.url.startsWith(dir)) ? { ...resolved, format: 'module' } : resolved
}
`

/**
 * Serves `source` in place of a relative import whose path ends in a key of `paths`, such as '/scripts/api.js',
 * and of an import whose specifier is a key of `urls`; a `source` that is a file: URL serves that file. Files below
 * a file: URL in `esmUnder` load as ES modules. Call it before importing the code under test.
 */
export function stubModules({ paths = {}, urls = {}, esmUnder = [] }) {
  register('data:text/javascript,' + encodeURIComponent(HOOKS), { data: { paths, urls, esmUnder } })
}
