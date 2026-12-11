import { comfyPageFixture as test } from '@e2e/fixtures/ComfyPage'
import {
  PACK_TAGS,
  addPackNode,
  keepMixlabOffNodeDrawHooks,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'

test.describe('probe mxStop draw hooks', { tag: [...PACK_TAGS, '@vue-nodes'] }, () => {
  test('lists mxStop draw hooks with the Mixlab badge off', async ({ comfyPage }) => {
    await keepMixlabOffNodeDrawHooks(comfyPage)
    await showEmptyGraphAtZoomOne(comfyPage)
    const id = await addPackNode(comfyPage, 'mxStop', [100, 60], [200, 80])
    await comfyPage.page.waitForTimeout(1500)
    const hooks = await comfyPage.page.evaluate((id) => {
      const node = window.app!.graph.getNodeById(id)!
      return ['onDrawForeground', 'onDrawBackground'].map((name) => ({
        name,
        own: Object.prototype.hasOwnProperty.call(node, name),
        source: String(Reflect.get(node, name)).slice(0, 160)
      }))
    }, id)
    console.log(JSON.stringify(hooks, null, 2))
  })
})
