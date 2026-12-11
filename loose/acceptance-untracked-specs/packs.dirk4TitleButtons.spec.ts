import {
  comfyExpect as expect,
  comfyPageFixture as test
} from '@e2e/fixtures/ComfyPage'
import type { ComfyPage } from '@e2e/fixtures/ComfyPage'
import {
  PACK_RENDERERS,
  PACK_TAGS,
  addPackNode,
  graphToClient,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'

const EVIDENCE = '/Users/ben/popbot/workspaces/dirk4/evidence'

async function clickHelp(
  comfyPage: ComfyPage,
  id: string | number,
  titleOffset: readonly [number, number]
) {
  if (comfyPage.isVueNodes) {
    await comfyPage.vueNodes
      .getNodeLocator(String(id))
      .getByRole('button', { name: 'Show help' })
      .click()
    return
  }
  const point = await comfyPage.page.evaluate(
    ([nodeId, [dx, dy]]) => {
      const node = window.app!.graph.getNodeById(nodeId)!
      return [node.pos[0] + node.size[0] - dx, node.pos[1] - dy] as const
    },
    [id, titleOffset] as const
  )
  const target = await graphToClient(comfyPage, point)
  await comfyPage.page.mouse.click(target.x, target.y)
}

for (const renderer of PACK_RENDERERS) {
  test.describe(
    `DIRK4 title buttons on ${renderer.name}`,
    { tag: [...PACK_TAGS, '@node', ...renderer.tags] },
    () => {
      test.beforeEach(async ({ comfyPage }) => {
        await showEmptyGraphAtZoomOne(comfyPage)
      })

      test('KJNodes help "?" opens the node description', async ({
        comfyPage
      }) => {
        const id = await addPackNode(
          comfyPage,
          'BlockifyMask',
          [200, 200],
          [320, 120]
        )
        await clickHelp(comfyPage, id, [11, 13])

        const popup = comfyPage.page.locator('.kj-documentation-popup')
        await expect(popup).toBeVisible()
        await expect(popup).toBeInViewport()
        await comfyPage.page.screenshot({
          path: `${EVIDENCE}/kjnodes-help-${renderer.name.replace(' ', '')}.png`
        })

        await clickHelp(comfyPage, id, [11, 13])
        await expect(popup).toHaveCount(0)
      })

      test('VHS help "?" opens the node help', async ({ comfyPage }) => {
        const id = await addPackNode(
          comfyPage,
          'VHS_LoadVideo',
          [100, 250],
          [340, 300]
        )
        await clickHelp(comfyPage, id, [12, 15])

        const help = comfyPage.page.locator('.VHS_floatinghelp')
        await expect(help).toContainText('Load Video')
        await expect(help).toBeVisible()
        await expect(help).toBeInViewport()
        await comfyPage.page.screenshot({
          path: `${EVIDENCE}/vhs-help-${renderer.name.replace(' ', '')}.png`
        })
      })
    }
  )
}
