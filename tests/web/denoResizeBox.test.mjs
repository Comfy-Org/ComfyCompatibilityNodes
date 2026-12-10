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

test('a crop drag holds the pointer on the element that got the pointerdown, as a Nodes 2.0 node element', () => {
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

test("a crop drag holds the pointer on the canvas when the canvas got the pointerdown, as on classic", () => {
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

test('a crop drag called outside an event dispatch holds the pointer on the canvas', () => {
  const node = nodeWithCropPreview()
  assert.equal(node.onMouseDown({ pointerId: 4, button: 0, buttons: 1 }, [50, 50]), true)
  assert.equal(appCanvas.capturedPointer, 4)
})
