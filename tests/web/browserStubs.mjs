export const frames = new Map()
const listeners = new Map()
let lastFrameId = 0

function listenersOf(type) {
  if (!listeners.has(type)) listeners.set(type, new Set())
  return listeners.get(type)
}

export const keyListeners = listenersOf('keydown')

export function documentListenerCount() {
  return [...listeners.values()].reduce((count, typed) => count + typed.size, 0)
}

function requestAnimationFrame(callback) {
  frames.set(++lastFrameId, callback)
  return lastFrameId
}

function cancelAnimationFrame(id) {
  frames.delete(id)
}

const document = {
  addEventListener(type, listener) {
    listenersOf(type).add(listener)
  },
  removeEventListener(type, listener) {
    listenersOf(type).delete(listener)
  },
  dispatchEvent(event) {
    for (const listener of [...listenersOf(event.type)]) listener(event)
    return !event.defaultPrevented
  }
}

Object.assign(globalThis, { requestAnimationFrame, cancelAnimationFrame, document })

export function runFrame(time) {
  const due = [...frames.values()]
  frames.clear()
  for (const callback of due) callback(time)
}

export function pressKey(which, { target = null, defaultPrevented = false } = {}) {
  const event = {
    type: 'keydown',
    which,
    target,
    defaultPrevented,
    preventDefault() {
      this.defaultPrevented = true
    }
  }
  document.dispatchEvent(event)
  return event
}
