export const frames = new Map()
export const keyListeners = new Set()
let lastFrameId = 0

globalThis.requestAnimationFrame = (callback) => {
  frames.set(++lastFrameId, callback)
  return lastFrameId
}
globalThis.cancelAnimationFrame = (id) => frames.delete(id)
globalThis.document = {
  addEventListener: (type, listener) => keyListeners.add(listener),
  removeEventListener: (type, listener) => keyListeners.delete(listener)
}

export function runFrame(time) {
  const due = [...frames.values()]
  frames.clear()
  for (const callback of due) callback(time)
}

export function pressKey(which, target = null) {
  const event = {
    which,
    target,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true
    }
  }
  for (const listener of keyListeners) listener(event)
  return event
}
