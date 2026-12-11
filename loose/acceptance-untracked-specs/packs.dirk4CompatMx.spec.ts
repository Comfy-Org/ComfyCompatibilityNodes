import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { NodeId } from '@comfyorg/graph-model/nodeId'
import { toNodeId } from '@comfyorg/graph-model/nodeId'
import type { ComfyPage } from '@e2e/fixtures/ComfyPage'
import {
  comfyExpect as expect,
  comfyPageFixture as test
} from '@e2e/fixtures/ComfyPage'
import {
  MAGENTA,
  PACK_TAGS,
  countColour,
  expectPackLoaded,
  keepMixlabOffNodeDrawHooks,
  nodeValue,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'
import {
  countQueueCalls,
  queueCalls
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks.a1'
import {
  paintKnobMagenta,
  widgetValues
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks.mxToolkit'

const EVIDENCE = '/Users/ben/popbot/workspaces/dirk4/evidence'

async function loadNode(
  comfyPage: ComfyPage,
  original: string,
  type: (original: string) => string
) {
  const workflow = JSON.parse(
    readFileSync(
      join(
        '/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-acceptance/browser_tests/assets/nodes2Acceptance',
        `${original}.json`
      ),
      'utf8'
    )
  )
  workflow.nodes[0].type = type(original)
  await comfyPage.page.evaluate(async (graph) => {
    await window.app!.loadGraphData(graph)
    const canvas = window.app!.canvas
    canvas.ds.scale = 1
    canvas.ds.offset[0] = 0
    canvas.ds.offset[1] = 0
    canvas.setDirty(true, true)
  }, workflow)
  const id = toNodeId('1')
  await expect(comfyPage.vueNodes.getNodeLocator(id)).toBeVisible()
  await comfyPage.nextFrame()
  return id
}

function control(comfyPage: ComfyPage, id: NodeId, name: string) {
  return comfyPage.vueNodes
    .getNodeLocator(id)
    .locator(`canvas[data-mx="${name}"]`)
}

async function knobPixels(
  comfyPage: ComfyPage,
  point: { x: number; y: number }
) {
  return countColour(
    comfyPage,
    { x: point.x - 10, y: point.y - 10, width: 20, height: 20 },
    MAGENTA,
    30
  )
}

const VARIANTS = [
  { name: 'compat', type: (original: string) => `${original} (Compat)` },
  { name: 'patched original', type: (original: string) => original }
] as const

for (const variant of VARIANTS)
  test.describe(
    `DIRK4 mx ${variant.name} on Nodes 2.0`,
    { tag: [...PACK_TAGS, '@node', '@vue-nodes'] },
    () => {
      test.beforeEach(async ({ comfyPage }) => {
        await keepMixlabOffNodeDrawHooks(comfyPage)
        await expectPackLoaded(comfyPage, 'ComfyUI-mxToolkit')
        await showEmptyGraphAtZoomOne(comfyPage)
      })

      test('Slider draws its knob and commits the dragged value on release', async ({
        comfyPage
      }) => {
        await paintKnobMagenta(comfyPage)
        const id = await loadNode(comfyPage, 'mxSlider', variant.type)
        expect(await widgetValues(comfyPage, id)).toMatchObject({ Xi: 20 })
        const box = (await control(comfyPage, id, 'mxslider').boundingBox())!
        const left = box.x + 10
        const width = box.width - 70
        const y = box.y + box.height / 2

        await comfyPage.canvasOps.dragAndDrop(
          { x: left + width * 0.2, y },
          { x: left + width * 0.8, y }
        )

        await expect
          .poll(() => widgetValues(comfyPage, id), {
            message: 'Xi/Xf committed on release'
          })
          .toMatchObject({ Xi: 80, Xf: 80 })
        await comfyPage.canvasOps.moveMouseToEmptyArea()
        await expect
          .poll(() => knobPixels(comfyPage, { x: left + width * 0.8, y }), {
            message: 'knob drawn at 80%'
          })
          .toBeGreaterThan(40)
        await comfyPage.vueNodes
          .getNodeLocator(id)
          .screenshot({
            path: `${EVIDENCE}/mx-slider-${variant.name.replace(' ', '-')}.png`
          })
      })

      test('Slider 2D draws its knob and commits the dragged point on release', async ({
        comfyPage
      }) => {
        await paintKnobMagenta(comfyPage)
        const id = await loadNode(comfyPage, 'mxSlider2D', variant.type)
        expect(await widgetValues(comfyPage, id)).toMatchObject({
          Xi: 512,
          Yi: 512
        })
        const box = (await control(comfyPage, id, 'mxslider2d').boundingBox())!
        const pad = {
          x: box.x + 10,
          y: box.y + 10,
          width: box.width - 70,
          height: box.height - 20
        }
        const target = {
          x: pad.x + pad.width * 0.125,
          y: pad.y + pad.height * 0.125
        }

        await comfyPage.canvasOps.dragAndDrop(
          { x: pad.x + pad.width / 2, y: pad.y + pad.height / 2 },
          target
        )

        await expect
          .poll(() => widgetValues(comfyPage, id), {
            message: 'Xi/Xf/Yi/Yf committed on release'
          })
          .toMatchObject({ Xi: 128, Xf: 128, Yi: 896, Yf: 896 })
        await comfyPage.canvasOps.moveMouseToEmptyArea()
        await expect
          .poll(() => knobPixels(comfyPage, target), {
            message: 'knob drawn at the dragged point'
          })
          .toBeGreaterThan(40)
        await comfyPage.vueNodes
          .getNodeLocator(id)
          .screenshot({
            path: `${EVIDENCE}/mx-slider2d-${variant.name.replace(' ', '-')}.png`
          })
      })

      test('Seed button picks a new seed and queues, as classic does', async ({
        comfyPage
      }) => {
        await countQueueCalls(comfyPage)
        const id = await loadNode(comfyPage, 'mxSeed', variant.type)
        expect(await widgetValues(comfyPage, id)).toMatchObject({ X: 0 })

        const button = comfyPage.vueNodes
          .getNodeLocator(id)
          .getByRole('button', { name: '▶ New seed and run' })
        await button.click()
        await expect
          .poll(() => queueCalls(comfyPage), {
            message:
              'like classic, the first click after load runs the loaded seed'
          })
          .toEqual({ queuePrompt: 1, interrupt: 1 })
        expect(
          await nodeValue(comfyPage, id, ['properties', 'seed']),
          'loaded seed kept on the first click, as on classic'
        ).toBe(0)

        await button.click()
        await expect
          .poll(() => queueCalls(comfyPage))
          .toEqual({ queuePrompt: 2, interrupt: 2 })
        const seed = await nodeValue(comfyPage, id, ['properties', 'seed'])
        expect(seed, 'new seed').not.toBe(0)
        expect(await widgetValues(comfyPage, id)).toMatchObject({ X: seed })
        await expect(
          comfyPage.vueNodes
            .getNodeLocator(id)
            .locator('[data-mx="seedhistory"] [data-index="0"]')
        ).toHaveText(String(seed))
        await comfyPage.vueNodes
          .getNodeLocator(id)
          .screenshot({
            path: `${EVIDENCE}/mx-seed-${variant.name.replace(' ', '-')}.png`
          })
      })

      test('Stop button queues the workflow', async ({ comfyPage }) => {
        await countQueueCalls(comfyPage)
        const id = await loadNode(comfyPage, 'mxStop', variant.type)

        await comfyPage.vueNodes
          .getNodeLocator(id)
          .getByRole('button', { name: '▶ Run (stops here)' })
          .click()

        await expect
          .poll(() => queueCalls(comfyPage))
          .toEqual({ queuePrompt: 1, interrupt: 0 })
        await comfyPage.vueNodes
          .getNodeLocator(id)
          .screenshot({
            path: `${EVIDENCE}/mx-stop-${variant.name.replace(' ', '-')}.png`
          })
      })
    }
  )
