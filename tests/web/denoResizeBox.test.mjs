import assert from 'node:assert/strict'
import { test } from 'node:test'

import { FakeElement, installFakeDocument, stubComfyModules } from './denoFakeDom.mjs'

stubComfyModules()
installFakeDocument()
const extensions = []
const appCanvas = new FakeElement('canvas')
globalThis.__denoTestApp = {
  canvas: { canvas: appCanvas, setDirty() {} },
  graph: { setDirtyCanvas() {} },
  registerExtension: (extension) => extensions.push(extension)
}

await import('../../web/comfyui-deno-custom-nodes/resolution_setup.js')

class ResizeBox {
  constructor() {
    this.type = 'DenoResolutionSetup (Compat)'
    this.pos = [0, 0]
    this.size = [320, 460]
    this.widgets = []
  }
}
extensions[0].beforeRegisterNodeDef(ResizeBox, { name: 'DenoResolutionSetup (Compat)' })

function nodeWithCropPreview() {
  appCanvas.capturedPointer = undefined
  const node = new ResizeBox()
  node.onNodeCreated()
  node.__denoCropPreview = {
    interactive: true,
    pointMode: false,
    axis: 'y',
    sourceRect: { x: 0, y: 0, width: 100, height: 100 },
    cropRect: { x: 0, y: 25, width: 100, height: 50 },
    sourceSize: { width: 100, height: 100 },
    targetSize: { width: 100, height: 50 }
  }
  return node
}

test('a Nodes 2.0 crop drag holds the pointer on the element whose pointerdown listener called onMouseDown', () => {
  const node = nodeWithCropPreview()
  const nodeElement = new FakeElement('div')
  let handled
  nodeElement.addEventListener('pointerdown', (event) => {
    Object.assign(event, { pointerId: 3, button: 0, buttons: 1 })
    handled = node.onMouseDown(event, [50, 50])
  })
  nodeElement.dispatchEvent(new Event('pointerdown'))
  assert.equal(handled, true)
  assert.equal(nodeElement.capturedPointer, 3)
  assert.equal(appCanvas.capturedPointer, undefined)
})

test('a crop drag holds the pointer on the canvas when the canvas got the pointerdown, as on classic', () => {
  const node = nodeWithCropPreview()
  let handled
  appCanvas.addEventListener(
    'pointerdown',
    (event) => {
      Object.assign(event, { pointerId: 5, button: 0, buttons: 1 })
      handled = node.onMouseDown(event, [50, 50])
    },
    { once: true }
  )
  appCanvas.dispatchEvent(new Event('pointerdown'))
  assert.equal(handled, true)
  assert.equal(appCanvas.capturedPointer, 5)
})

test('a crop drag whose currentTarget cannot hold a pointer, such as window, holds it on the canvas', () => {
  const node = nodeWithCropPreview()
  const event = { pointerId: 7, button: 0, buttons: 1, currentTarget: new EventTarget() }
  assert.equal(node.onMouseDown(event, [50, 50]), true)
  assert.equal(appCanvas.capturedPointer, 7)
})

test('a crop drag called outside an event dispatch holds the pointer on the canvas', () => {
  const node = nodeWithCropPreview()
  assert.equal(node.onMouseDown({ pointerId: 4, button: 0, buttons: 1 }, [50, 50]), true)
  assert.equal(appCanvas.capturedPointer, 4)
})

test('a Nodes 2.0 crop drag keeps the pointer on the node element after the frontend drops its press capture', () => {
  const node = nodeWithCropPreview()
  const nodeElement = new FakeElement('div')
  const pressedChild = new FakeElement('div')
  nodeElement.addEventListener('pointerdown', (event) => {
    pressedChild.setPointerCapture(event.pointerId)
    if (node.onMouseDown(event, [50, 50]) && pressedChild.hasPointerCapture(event.pointerId))
      pressedChild.releasePointerCapture(event.pointerId)
  })
  const down = Object.assign(new Event('pointerdown'), { pointerId: 5, button: 0, buttons: 1 })
  Object.defineProperty(down, 'target', { value: pressedChild })
  nodeElement.dispatchEvent(down)
  assert.equal(nodeElement.capturedPointer, 5)
})

test("a crop drag ends when its element loses the pointer, not when a child's capture ends", () => {
  const node = nodeWithCropPreview()
  const nodeElement = new FakeElement('div')
  nodeElement.addEventListener('pointerdown', (event) => {
    Object.assign(event, { pointerId: 6, button: 0, buttons: 1 })
    node.onMouseDown(event, [50, 50])
  })
  nodeElement.dispatchEvent(new Event('pointerdown'))
  const lost = (target) => {
    const event = Object.assign(new Event('lostpointercapture'), { pointerId: 6 })
    if (target) Object.defineProperty(event, 'target', { value: target })
    nodeElement.dispatchEvent(event)
  }
  lost(new FakeElement('div'))
  assert.equal(node.__denoCropDrag.active, true)
  lost()
  assert.equal(node.__denoCropDrag.active, false)
})
