import { registerHooks } from 'node:module'

export class FakeElement extends EventTarget {
  constructor(tagName) {
    super()
    this.tagName = String(tagName).toUpperCase()
    this.children = []
    this.style = {}
    this.dataset = {}
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false }
    this.textContent = ''
    this.parentNode = null
  }
  get isConnected() {
    return false
  }
  get firstChild() {
    return this.children[0] ?? null
  }
  append(...nodes) {
    for (const node of nodes) this.appendChild(node)
  }
  get parentElement() {
    return this.parentNode
  }
  get nextSibling() {
    const siblings = this.parentNode?.children ?? []
    return siblings[siblings.indexOf(this) + 1] ?? null
  }
  appendChild(node) {
    return this.insertBefore(node, null)
  }
  replaceChildren(...nodes) {
    this.children = []
    this.append(...nodes)
  }
  insertBefore(node, reference) {
    if (node && typeof node === 'object') {
      if (node.parentNode)
        node.parentNode.children = node.parentNode.children.filter((child) => child !== node)
      node.parentNode = this
      const index = reference ? this.children.indexOf(reference) : -1
      if (index < 0) this.children.push(node)
      else this.children.splice(index, 0, node)
    }
    return node
  }
  remove() {
    if (this.parentNode)
      this.parentNode.children = this.parentNode.children.filter((child) => child !== this)
  }
  removeChild(node) {
    node.remove()
    return node
  }
  setAttribute(name, value) {
    this[`attr:${name}`] = String(value)
  }
  getAttribute(name) {
    return this[`attr:${name}`] ?? null
  }
  removeAttribute(name) {
    delete this[`attr:${name}`]
  }
  matches(selector) {
    const attribute = /^\[([a-z0-9-]+)(?:="([^"]*)")?\]$/.exec(selector)
    if (!attribute) return this.tagName === selector.toUpperCase()
    const [, name, value] = attribute
    const actual = name.startsWith('data-')
      ? this.dataset[name.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())]
      : this.getAttribute(name)
    return value === undefined ? actual !== undefined && actual !== null : actual === value
  }
  querySelectorAll(selector) {
    return this.children.flatMap((child) => [
      ...(child.matches(selector) ? [child] : []),
      ...child.querySelectorAll(selector)
    ])
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null
  }
  closest() {
    return null
  }
  contains() {
    return false
  }
  focus() {}
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }
  }
  setPointerCapture(pointerId) {
    this.capturedPointer = pointerId
  }
  releasePointerCapture(pointerId) {
    if (this.capturedPointer === pointerId) this.capturedPointer = null
  }
  hasPointerCapture(pointerId) {
    return this.capturedPointer === pointerId
  }
}

export function installFakeDocument() {
  globalThis.document = {
    createElement: (tag) => new FakeElement(tag),
    createElementNS: (_namespace, tag) => new FakeElement(tag),
    body: new FakeElement('body'),
    head: new FakeElement('head'),
    getElementById: () => null,
    addEventListener() {},
    removeEventListener() {}
  }
}

export function stubComfyModules() {
  const stubs = {
    '/scripts/app.js': 'export const app = globalThis.__denoTestApp',
    '/scripts/api.js': 'export const api = globalThis.__denoTestApi'
  }
  registerHooks({
    resolve(specifier, context, nextResolve) {
      const stub = Object.keys(stubs).find((suffix) => specifier.endsWith(suffix))
      if (stub)
        return {
          url: `data:text/javascript,${encodeURIComponent(stubs[stub])}`,
          shortCircuit: true
        }
      return nextResolve(specifier, context)
    }
  })
}
