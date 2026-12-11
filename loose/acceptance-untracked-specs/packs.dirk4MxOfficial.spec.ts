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
  PACK_RENDERERS,
  PACK_TAGS,
  expectPackLoaded,
  graphToClient,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'
import {
  countQueueCalls,
  queueCalls
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks.a1'
import { widgetValues } from '@e2e/fixtures/helpers/nodes2AcceptancePacks.mxToolkit'

const EVIDENCE = '/Users/ben/popbot/workspaces/dirk4/evidence'
const PORT = new URL(process.env.PLAYWRIGHT_TEST_URL ?? 'http://x:0').port
const ASSETS =
  '/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-acceptance/browser_tests/assets/nodes2Acceptance'

const VARIANTS = [
  { name: 'original', type: (original: string) => original },
  { name: 'compat', type: (original: string) => `${original} (Compat)` }
] as const

async function loadNode(comfyPage: ComfyPage, original: string, type: string) {
  const registered = await comfyPage.page.evaluate(
    (nodeType) => nodeType in window.LiteGraph!.registered_node_types,
    type
  )
  test.skip(!registered, `${type} is not registered on this backend`)
  const workflow = JSON.parse(
    readFileSync(join(ASSETS, `${original}.json`), 'utf8')
  )
  workflow.nodes[0].type = type
  await comfyPage.page.evaluate(async (graph) => {
    await window.app!.loadGraphData(graph)
    const canvas = window.app!.canvas
    canvas.ds.scale = 1
    canvas.ds.offset[0] = 0
    canvas.ds.offset[1] = 0
    canvas.setDirty(true, true)
  }, workflow)
  await comfyPage.nextFrame()
  return toNodeId('1')
}

async function clickTitleButton(
  comfyPage: ComfyPage,
  id: NodeId,
  label: string
) {
  if (comfyPage.isVueNodes) {
    await comfyPage.vueNodes
      .getNodeLocator(id)
      .getByRole('button', { name: label })
      .click()
    return
  }
  const point = await comfyPage.page.evaluate((nodeId) => {
    const node = window.app!.graph.getNodeById(nodeId)!
    const area = node.title_buttons[0]._last_area
    return [
      node.pos[0] + area[0] + area[2] / 2,
      node.pos[1] + area[1] + area[3] / 2
    ] as const
  }, id)
  const target = await graphToClient(comfyPage, point)
  await comfyPage.page.mouse.click(target.x, target.y)
}

async function seed(comfyPage: ComfyPage, id: NodeId) {
  return comfyPage.page.evaluate(
    (nodeId) => window.app!.graph.getNodeById(nodeId)!.properties.seed,
    id
  )
}

for (const renderer of PACK_RENDERERS)
  for (const variant of VARIANTS)
    test.describe(
      `DIRK4 mx official ${variant.name} on ${renderer.name}`,
      { tag: [...PACK_TAGS, '@node', ...renderer.tags] },
      () => {
        const shot = (node: string) =>
          `${EVIDENCE}/mx-official-${node}-${variant.name}-${renderer.name.replace(' ', '')}-${PORT}.png`

        test.beforeEach(async ({ comfyPage }) => {
          await expectPackLoaded(comfyPage, 'ComfyUI-mxToolkit')
          await showEmptyGraphAtZoomOne(comfyPage)
        })

        test('Seed title button re-runs, then rolls a new seed', async ({
          comfyPage
        }) => {
          const id = await loadNode(comfyPage, 'mxSeed', variant.type('mxSeed'))
          await countQueueCalls(comfyPage)

          const clicks = 2
          await clickTitleButton(comfyPage, id, 'New seed')
          await expect
            .poll(() => queueCalls(comfyPage))
            .toEqual({ queuePrompt: 1, interrupt: 1 })
          expect(await seed(comfyPage, id)).toBe(0)

          await clickTitleButton(comfyPage, id, 'New seed')
          await expect
            .poll(() => queueCalls(comfyPage))
            .toEqual({ queuePrompt: clicks, interrupt: clicks })
          const rolled = await seed(comfyPage, id)
          expect(rolled).not.toBe(0)
          expect(await widgetValues(comfyPage, id)).toMatchObject({
            X: rolled
          })
          await comfyPage.page.screenshot({ path: shot('seed') })
        })

        test('Stop title button queues without interrupting', async ({
          comfyPage
        }) => {
          const id = await loadNode(comfyPage, 'mxStop', variant.type('mxStop'))
          await countQueueCalls(comfyPage)

          await clickTitleButton(comfyPage, id, 'Queue prompt')
          await expect
            .poll(() => queueCalls(comfyPage))
            .toEqual({ queuePrompt: 1, interrupt: 0 })
          await comfyPage.page.screenshot({ path: shot('stop') })
        })
      }
    )
