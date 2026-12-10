import assert from 'node:assert/strict'
import { test } from 'node:test'

import { registered } from './appStub.mjs'
import { runFrame } from './browserStubs.mjs'

await import('../../web/comfyui_fill-nodes/bullet_hell_game.js')
const [bulletHell] = registered

const FIELD_ORIGIN = [23, 49]
let time = 0

function drawField(field, node) {
  const drawn = { ship: null, texts: [] }
  let origin = null
  const ctx = {
    save() {},
    restore() {},
    rotate() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    arc() {},
    fillRect() {},
    fillText(text) {
      drawn.texts.push(text)
    },
    translate(x, y) {
      origin = [x, y]
    },
    fill() {
      if (this.fillStyle === 'lime') drawn.ship = origin
    }
  }
  field.draw(ctx, node, 646, 26, 20)
  return drawn
}

function addBulletHell(t) {
  const node = {
    comfyClass: 'FL_BulletHellGame (Compat)',
    widgets: [],
    graph: { list_of_graphcanvas: [{}] },
    addWidget(type, name) {
      this.widgets.push({ type, name })
    },
    addCustomWidget(widget) {
      this.widgets.push(widget)
    },
    setDirtyCanvas() {}
  }
  bulletHell.nodeCreated(node)
  const field = node.widgets.find((widget) => widget.type === 'fl_bullet_hell')
  field.computedHeight = 446
  node.onAdded()
  t.after(() => node.onRemoved())
  function draw() {
    return drawField(field, node)
  }
  draw()
  return {
    draw,
    pointer(type, [x, y], buttons = 1) {
      field.mouse({ type, button: 0, buttons }, [FIELD_ORIGIN[0] + x, FIELD_ORIGIN[1] + y], node)
    }
  }
}

function play(frames) {
  for (let i = 0; i < frames; i++) runFrame((time += 1000))
}

test('a press moves the ship to the pointer and a held drag moves it, kept inside the field', (t) => {
  const game = addBulletHell(t)
  game.pointer('pointerdown', [100, 100])
  assert.deepEqual(game.draw().ship, [100, 100])
  game.pointer('pointermove', [300, 200])
  assert.deepEqual(game.draw().ship, [300, 200])
  game.pointer('pointermove', [2000, -50])
  assert.deepEqual(game.draw().ship, [600, 0])
})

test('after Game Over a press restarts the game', (t) => {
  t.mock.method(Math, 'random', () => 0.5)
  const game = addBulletHell(t)
  play(100)
  assert.ok(game.draw().texts.includes('Game Over'))
  game.pointer('pointerdown', [100, 100])
  assert.deepEqual(game.draw().texts, ['Score: 0', 'Lives: 3', 'Level: 1'])
})
