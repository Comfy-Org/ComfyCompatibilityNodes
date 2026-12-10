import assert from 'node:assert/strict'
import { test } from 'node:test'

import { capturePointerDrag } from '../../web/comfyui-deno-custom-nodes/pointer_drag.js'

class FakeElement extends EventTarget {
  captured = new Set()
  failCapture = false
  setPointerCapture(id) {
    if (this.failCapture) throw new Error('InvalidPointerId')
    this.captured.add(id)
  }
  hasPointerCapture(id) {
    return this.captured.has(id)
  }
  releasePointerCapture(id) {
    this.captured.delete(id)
  }
}

function pointer(type, pointerId, clientX = 0) {
  const event = new Event(type)
  Object.assign(event, { pointerId, clientX })
  return event
}

function drag(element) {
  const log = []
  const release = capturePointerDrag(element, pointer('pointerdown', 7), {
    move: (event) => log.push(`move ${event.clientX}`),
    end: (event) => log.push(`end ${event.type}`),
    done: () => log.push('done')
  })
  return { log, release }
}

test('a drag captures its pointer on the element and follows only that pointer', () => {
  const element = new FakeElement()
  const { log } = drag(element)
  assert.ok(element.hasPointerCapture(7))
  element.dispatchEvent(pointer('pointermove', 7, 10))
  element.dispatchEvent(pointer('pointermove', 8, 99))
  assert.deepEqual(log, ['move 10'])
})

for (const type of ['pointerup', 'pointercancel']) {
  test(`${type} ends the drag, releases capture and stops listening`, () => {
    const element = new FakeElement()
    const { log } = drag(element)
    element.dispatchEvent(pointer(type, 7))
    element.dispatchEvent(pointer('pointermove', 7, 20))
    element.dispatchEvent(pointer('pointerup', 7))
    assert.equal(element.hasPointerCapture(7), false)
    assert.deepEqual(log, [`end ${type}`, 'done'])
  })
}

test('losing capture ends the drag once', () => {
  const element = new FakeElement()
  const { log, release } = drag(element)
  element.dispatchEvent(pointer('lostpointercapture', 8))
  element.dispatchEvent(pointer('lostpointercapture', 7))
  release()
  element.dispatchEvent(pointer('pointermove', 7, 30))
  assert.deepEqual(log, ['done'])
})

test('a drag whose capture fails cleans up at once', () => {
  const element = new FakeElement()
  element.failCapture = true
  const { log } = drag(element)
  element.dispatchEvent(pointer('pointermove', 7, 40))
  assert.deepEqual(log, ['done'])
})
