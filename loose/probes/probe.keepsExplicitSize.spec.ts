import {
  comfyExpect as expect,
  comfyPageFixture as test
} from '@e2e/fixtures/ComfyPage'
import type { ComfyPage } from '@e2e/fixtures/ComfyPage'
import {
  PACK_TAGS,
  addPackNode,
  nodeScreenRect,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'

async function sizeAfterRemovingWidgets(comfyPage: ComfyPage) {
  const id = await addPackNode(comfyPage, 'KSampler', [100, 60])
    const before = await comfyPage.page.evaluate((id) => {
    const node = window.app!.graph.getNodeById(id)!
    node.setSize([node.size[0], 3864])
    return { widgets: node.widgets!.length, size: [...node.size] }
  }, id)
  await comfyPage.nextFrame()
  const after = await comfyPage.page.evaluate((id) => {
    const node = window.app!.graph.getNodeById(id)!
    node.widgets!.splice(2)
    window.app!.canvas.setDirty(true, true)
    return { widgets: node.widgets!.length }
  }, id)
  await comfyPage.nextFrame()
  await comfyPage.nextFrame()
  const size = await comfyPage.page.evaluate(
    (id) => [...window.app!.graph.getNodeById(id)!.size],
    id
  )
  const rect = await nodeScreenRect(comfyPage, id)
  return { before, after, size, renderedHeight: rect.height }
}

for (const vue of [false, true]) {
  test.describe(
    `probe explicit size kept (${vue ? 'Nodes 2.0' : 'classic'})`,
    { tag: [...PACK_TAGS, ...(vue ? ['@vue-nodes'] : [])] },
    () => {
      test('node keeps its set height after widgets are removed', async ({
        comfyPage
      }) => {
        await showEmptyGraphAtZoomOne(comfyPage)
        const result = await sizeAfterRemovingWidgets(comfyPage)
        console.log(JSON.stringify(result))
        expect(result.size[1]).toBeGreaterThan(3000)
      })
    }
  )
}
