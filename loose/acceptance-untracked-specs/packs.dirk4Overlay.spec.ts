import {
  comfyExpect as expect,
  comfyPageFixture as test
} from '@e2e/fixtures/ComfyPage'
import {
  PACK_TAGS,
  RED,
  addPackNode,
  colourCentre,
  countColour,
  nodeScreenRect,
  padRect,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'
import { greyLabelPixels } from '@e2e/fixtures/helpers/nodes2AcceptancePacks.rgthree'

const EVIDENCE = '/Users/ben/popbot/workspaces/dirk4/evidence'
const BUILD = process.env.DIRK4_BUILD ?? 'unknown'
const DENO_STROKE = [79, 255, 142] as const

for (const renderer of ['nodes2', 'classic'] as const) {
  test.describe(
    `DIRK4 overlay ${renderer}`,
    {
      tag: [...PACK_TAGS, '@node', ...(renderer === 'nodes2' ? ['@vue-nodes'] : [])]
    },
    () => {
      test.beforeEach(async ({ comfyPage }) => {
        await showEmptyGraphAtZoomOne(comfyPage)
      })

      test('rgthree reroute and relay text', async ({ comfyPage }) => {
        const reroute = await addPackNode(comfyPage, 'Reroute (rgthree)', [200, 150], [160, 30])
        const relay = await addPackNode(comfyPage, 'Mute / Bypass Relay (rgthree)', [200, 300], [360, 97])
        await comfyPage.page.evaluate(([a, b]) => {
          const g = window.app!.graph
          g.getNodeById(a)!.title = 'HELLO'
          g.getNodeById(a)!.properties.showLabel = true
          g.getNodeById(b)!.properties.on_muted_inputs = 'ACTIVE'
          window.app!.canvas.setDirty(true, true)
        }, [reroute, relay])
        await comfyPage.nextFrame()
        await comfyPage.page.screenshot({
          path: `${EVIDENCE}/overlay-rgthree-${renderer}-${BUILD}.png`,
          clip: { x: 0, y: 0, width: 900, height: 600 }
        })
      })

      test('rgthree setProperty path', async ({ comfyPage }) => {
        const id = await addPackNode(comfyPage, 'Reroute (rgthree)', [300, 300], [160, 30])
        await comfyPage.page.evaluate((nodeId) => {
          const node = window.app!.graph.getNodeById(nodeId)!
          node.title = 'HELLO'
          node.setProperty('showLabel', false)
        }, id)
        const without = await greyLabelPixels(comfyPage, id)
        await comfyPage.page.evaluate((nodeId) => {
          window.app!.graph.getNodeById(nodeId)!.setProperty('showLabel', true)
        }, id)
        await expect
          .poll(async () => (await greyLabelPixels(comfyPage, id)) - without)
          .toBeGreaterThan(30)
        const relay = await addPackNode(comfyPage, 'Mute / Bypass Relay (rgthree)', [300, 450], [360, 80])
        const magenta = await comfyPage.page.evaluate(() => {
          window.LiteGraph!.WIDGET_SECONDARY_TEXT_COLOR = '#ff00ff'
          return [255, 0, 255] as const
        })
        const before = await countColour(comfyPage, padRect(await nodeScreenRect(comfyPage, relay), 4), magenta, 30)
        await comfyPage.page.evaluate((nodeId) => {
          window.app!.graph.getNodeById(nodeId)!.setProperty('on_muted_inputs', 'ACTIVE')
        }, relay)
        await expect
          .poll(async () => (await countColour(comfyPage, padRect(await nodeScreenRect(comfyPage, relay), 4), magenta, 30)) - before)
          .toBeGreaterThan(40)
      })

      test('deno resolution setup summary', async ({ comfyPage }) => {
        const id = await addPackNode(comfyPage, 'DenoResolutionSetup', [200, 100])
        await comfyPage.nextFrame()
        const rect = padRect(await nodeScreenRect(comfyPage, id), 4)
        const stroke = await countColour(comfyPage, rect, DENO_STROKE, 40)
        const widgets = await comfyPage.page.evaluate((nodeId) => {
          const node = window.app!.graph.getNodeById(nodeId)!
          return {
            size: [...node.size],
            lastYs: node.widgets?.map((w) => [w.name, w.last_y ?? null])
          }
        }, id)
        console.log('DENO', renderer, BUILD, JSON.stringify({ rect, stroke, widgets }))
        await comfyPage.page.screenshot({
          path: `${EVIDENCE}/overlay-deno-${renderer}-${BUILD}.png`,
          clip: { x: 0, y: 0, width: 1000, height: 900 }
        })
        expect(stroke, 'deno preview stroke pixels').toBeGreaterThan(200)
      })

      test('impact ultralytics red cross on SEGM_DETECTOR', async ({ comfyPage }) => {
        const id = await addPackNode(comfyPage, 'UltralyticsDetectorProvider', [200, 150], [320, 80])
        const model = await comfyPage.page.evaluate((nodeId) => {
          const node = window.app!.graph.getNodeById(nodeId)!
          return node.widgets?.find((w) => w.name === 'model_name')?.value ?? null
        }, id)
        const rect = padRect(await nodeScreenRect(comfyPage, id), 12)
        const red = await countColour(comfyPage, rect, RED, 60)
        const centre = await colourCentre(comfyPage, rect, RED, 60)
        const slot =
          renderer === 'nodes2'
            ? await comfyPage.vueNodes
                .getNodeLocator(id)
                .getByText('SEGM_DETECTOR')
                .boundingBox()
            : await comfyPage.page.evaluate((nodeId) => {
                const node = window.app!.graph.getNodeById(nodeId)!
                const p = node.getConnectionPos(false, 1)
                const [x, y] = window.app!.canvasPosToClientPos([p[0], p[1]])
                return { x, y, width: 0, height: 0 }
              }, id)
        console.log('IMPACT', renderer, BUILD, JSON.stringify({ model, rect, red, centre, slot }))
        await comfyPage.page.screenshot({
          path: `${EVIDENCE}/overlay-impact-${renderer}-${BUILD}.png`,
          clip: { x: 0, y: 0, width: 900, height: 500 }
        })
        expect(red, 'red cross pixels').toBeGreaterThan(30)
      })
    }
  )
}
